/**
 * Ein Abgleich: fremde Änderungen holen und einführen, fehlende Bilder holen, eigene
 * Änderungen senden, eigene Bilder hochladen. Unabhängig von Browser und Transport; die
 * Erweiterung und die Webseite geben Speicher, Bibliothek und Transport hinein.
 *
 * Gesendet wird nur, was dieses Gerät gestempelt hat und jünger ist als der zuletzt
 * gesendete Stand. Beim allerersten Senden geht der ganze Bestand hinaus.
 */
import type { AssetStore } from '../data/assets';
import { sha256Hex } from '../data/assets';
import { libraryRefs } from '../data/snapshots';
import type { AssetRef, Library } from '../domain/types';
import { formatHlc, ORIGIN, parseHlc, type Hlc } from './hlc';
import { applyChanges, collectChanges, type ChangeSet } from './merge';
import { keepRemovedInTrash } from './removed';
import { REVIEW_THRESHOLD, reviewOf, reviewSize, type SyncReview } from './review';
import { createSyncState, type SyncState } from './state';
import { ServerError, type SyncTransport } from './transport';
import { imageId, openImage, openJson, sealImage, sealJson, VaultError, type VaultKeys } from './vault';

export const BLOCK_VERSION = 1;

export interface SyncBlock {
  v: typeof BLOCK_VERSION;
  node: string;
  changes: ChangeSet;
}

/** Was der Abgleich an der Bibliothek braucht; die Datenschicht setzt es um. */
export interface SyncLibraryAccess {
  /** Bibliothek und Sync-Zustand, gemeinsam gelesen. */
  read(): Promise<{ library: Library; sync: SyncState }>;
  /** Führt fremde Änderungen ein, ohne sie als eigene zu stempeln. */
  merge(fn: (library: Library, sync: SyncState) => { library: Library; sync: SyncState } | null, options?: { snapshot?: boolean }): Promise<Library>;
}

/** Fortschritt dieses Geräts beim Transport; liegt nur im Gerät. */
export interface SyncProgress {
  cursor: number;
  /** Uhrstand beim letzten Senden; null heißt: noch nie gesendet. */
  pushed: Hlc | null;
  /** Fingerabdruck der zuletzt geprüften Bildverweise. */
  images: string;
  /** Bilder, die der Server bei dieser Prüfung als zu groß abgelehnt hat; sie bleiben nur hier. */
  imagesTooLarge?: number;
  /** Beim nächsten Abgleich den fremden Stand übernehmen statt zusammenzuführen. */
  adopt: boolean;
  /** Bis zu diesem Block hat jemand einem großen Schub zugestimmt. */
  approvedUpTo: number;
}

/**
 * Wer einen Tresor anlegt, sendet beim ersten Mal alles. Wer einem beitritt, übernimmt den
 * fremden Stand und sendet danach nur, was er selbst stempelt (ab ORIGIN).
 */
export const initialProgress = (adopt: boolean): SyncProgress => ({ cursor: 0, pushed: adopt ? ORIGIN : null, images: '', adopt, approvedUpTo: 0 });

export interface RoundResult {
  progress: SyncProgress;
  received: number;
  /** Zurückgehaltene Änderungen, die auf Zustimmung warten (0: keine). */
  held: number;
  sent: number;
  imagesIn: number;
  imagesOut: number;
  /** Bilder über der Grenze des Servers: übersprungen statt den Abgleich abzubrechen. */
  imagesTooLarge: number;
}

export interface RoundDeps {
  library: SyncLibraryAccess;
  assets: AssetStore;
  transport: SyncTransport;
  keys: VaultKeys;
  /** Speichert den Fortschritt sofort, damit ein abgebrochener Abgleich dort weitermacht. */
  saveProgress(progress: SyncProgress): Promise<void>;
  /** Legt einen zurückgehaltenen Schub zur Rückfrage ab (null: keiner wartet). */
  saveReview(review: SyncReview | null): Promise<void>;
  now(): number;
}

const IMAGE_BATCH = 2000;

function isBlock(value: unknown): value is SyncBlock {
  const v = value as Partial<SyncBlock> | null;
  return !!v && v.v === BLOCK_VERSION && typeof v.node === 'string' && !!v.changes && Array.isArray(v.changes.fields);
}

function onlyFrom(changes: ChangeSet, node: string): ChangeSet {
  const own = (stamp: Hlc): boolean => parseHlc(stamp)?.node === node;
  return {
    fields: changes.fields.filter((c) => own(c.stamp)),
    tombstones: changes.tombstones.filter((c) => own(c.stamp)),
    visits: changes.visits
  };
}

const changeCount = (c: ChangeSet): number => c.fields.length + c.tombstones.length + c.visits.length;

/** Lokaler Bestand wird beim Übernehmen geleert; Geräte-Einstellungen bleiben. */
function emptied(library: Library, sync: SyncState): { library: Library; sync: SyncState } {
  return {
    library: { ...library, favorites: [], groups: [], trash: [] },
    sync: { ...createSyncState(sync.node), clock: sync.clock }
  };
}

interface OpenBlock {
  cursor: number;
  block: SyncBlock;
}

/** Holt alle fremden Blöcke ab dem Stand, entschlüsselt; die Daten sind klein. */
async function fetchBlocks(deps: RoundDeps, cursor: number): Promise<{ blocks: OpenBlock[]; cursor: number }> {
  const blocks: OpenBlock[] = [];
  let more = true;
  while (more) {
    const page = await deps.transport.pull(cursor);
    for (const raw of page.blocks) {
      if (raw.device === deps.transport.device) continue;
      const block = await openJson(deps.keys, raw.data);
      if (!isBlock(block)) throw new VaultError('bad-data');
      blocks.push({ cursor: raw.cursor, block });
    }
    cursor = page.cursor;
    more = page.more;
  }
  return { blocks, cursor };
}

function applyBlocks(state: { library: Library; sync: SyncState }, blocks: OpenBlock[]): { library: Library; sync: SyncState; applied: number } {
  let applied = 0;
  for (const { block } of blocks) {
    const result = applyChanges(state.library, state.sync, block.changes);
    state = { library: result.library, sync: result.state };
    applied += result.applied;
  }
  return { ...state, applied };
}

/**
 * Führt Blöcke ein. Was dabei verschwindet, bleibt im Papierkorb dieses Geräts. Beim Übernehmen
 * (Beitritt) wird der lokale Bestand ersetzt; davor sichert ein Sicherungsstand.
 */
async function mergeBlocks(deps: RoundDeps, blocks: OpenBlock[], adopt: boolean): Promise<number> {
  let received = 0;
  if (blocks.length === 0 && !adopt) return 0;
  await deps.library.merge(
    (library, sync) => {
      const result = applyBlocks(adopt ? emptied(library, sync) : { library, sync }, blocks);
      received = result.applied;
      if (result.applied === 0 && !adopt) return null;
      return { library: adopt ? result.library : keepRemovedInTrash(library, result.library, deps.now()), sync: result.sync };
    },
    { snapshot: adopt }
  );
  return received;
}

/**
 * Fremde Änderungen holen. Bringen sie mehr als REVIEW_THRESHOLD Änderungen an Favoriten und
 * Gruppen, die noch niemand freigegeben hat, wartet der Schub: der Stand bleibt, die Rückfrage
 * liegt im Speicher. Freigegebenes (bis approvedUpTo) geht ohne Frage hinein.
 */
async function pull(deps: RoundDeps, progress: SyncProgress): Promise<{ progress: SyncProgress; received: number; held: number }> {
  const fetched = await fetchBlocks(deps, progress.cursor);
  if (progress.adopt) {
    const received = await mergeBlocks(deps, fetched.blocks, true);
    progress = { ...progress, cursor: fetched.cursor, adopt: false, approvedUpTo: fetched.cursor };
    await deps.saveReview(null);
    await deps.saveProgress(progress);
    return { progress, received, held: 0 };
  }

  const approved = fetched.blocks.filter((b) => b.cursor <= progress.approvedUpTo);
  const rest = fetched.blocks.filter((b) => b.cursor > progress.approvedUpTo);
  let received = await mergeBlocks(deps, approved, false);

  if (rest.length > 0) {
    const { library, sync } = await deps.library.read();
    const summary = reviewOf(library, applyBlocks({ library, sync }, rest).library);
    if (reviewSize(summary) > REVIEW_THRESHOLD) {
      const upTo = rest[rest.length - 1]!.cursor;
      await deps.saveReview({ ...summary, upTo, createdAt: deps.now() });
      progress = { ...progress, cursor: Math.max(progress.cursor, progress.approvedUpTo) };
      await deps.saveProgress(progress);
      return { progress, received, held: reviewSize(summary) };
    }
    received += await mergeBlocks(deps, rest, false);
  }
  progress = { ...progress, cursor: fetched.cursor };
  await deps.saveReview(null);
  await deps.saveProgress(progress);
  return { progress, received, held: 0 };
}

async function push(deps: RoundDeps, progress: SyncProgress): Promise<{ progress: SyncProgress; sent: number }> {
  const { library, sync } = await deps.library.read();
  const all = collectChanges(sync, library, progress.pushed);
  const changes = progress.pushed === null ? all : onlyFrom(all, sync.node);
  const mark = formatHlc(sync.clock.ms, sync.clock.counter, sync.node);
  const sent = changeCount(changes);
  if (sent > 0) {
    const block: SyncBlock = { v: BLOCK_VERSION, node: sync.node, changes };
    await deps.transport.push(await sealJson(deps.keys, block));
  }
  progress = { ...progress, pushed: mark };
  await deps.saveProgress(progress);
  return { progress, sent };
}

async function idsFor(keys: VaultKeys, refs: AssetRef[]): Promise<Map<string, AssetRef>> {
  const ids = new Map<string, AssetRef>();
  for (const ref of refs) ids.set(await imageId(keys, ref), ref);
  return ids;
}

async function imagesDown(deps: RoundDeps, library: Library): Promise<number> {
  const wanted: AssetRef[] = [];
  for (const ref of libraryRefs(library)) if (!(await deps.assets.has(ref))) wanted.push(ref);
  let count = 0;
  for (const [id, ref] of await idsFor(deps.keys, wanted)) {
    const data = await deps.transport.getImage(id);
    if (!data) continue;
    const image = await openImage(deps.keys, data);
    if ((await sha256Hex(image.data.buffer)) !== ref) throw new VaultError('bad-data');
    await deps.assets.putBlob(new Blob([image.data], { type: image.type }));
    count += 1;
  }
  return count;
}

async function imagesUp(deps: RoundDeps, progress: SyncProgress, library: Library): Promise<{ progress: SyncProgress; count: number }> {
  const refs = libraryRefs(library).sort();
  const signature = await sha256Hex(new TextEncoder().encode(refs.join('\n')).buffer);
  if (signature === progress.images) return { progress, count: 0 };
  const ids = await idsFor(deps.keys, refs);
  const all = [...ids.keys()];
  let count = 0;
  let tooLarge = 0;
  for (let i = 0; i < all.length; i += IMAGE_BATCH) {
    for (const id of await deps.transport.missingImages(all.slice(i, i + IMAGE_BATCH))) {
      const blob = await deps.assets.get(ids.get(id)!);
      if (!blob) continue;
      try {
        await deps.transport.putImage(id, await sealImage(deps.keys, blob.type, new Uint8Array(await blob.arrayBuffer())));
        count += 1;
      } catch (error) {
        // Ein einzelnes zu großes Bild hält den Abgleich nicht auf; es bleibt auf diesem Gerät und wird genannt.
        if (!(error instanceof ServerError && error.code === 'too-large')) throw error;
        tooLarge += 1;
      }
    }
  }
  progress = { ...progress, images: signature, imagesTooLarge: tooLarge };
  await deps.saveProgress(progress);
  return { progress, count };
}

export async function syncRound(deps: RoundDeps, start: SyncProgress): Promise<RoundResult> {
  const pulled = await pull(deps, start);
  const imagesIn = await imagesDown(deps, (await deps.library.read()).library);
  const pushed = await push(deps, pulled.progress);
  const up = await imagesUp(deps, pushed.progress, (await deps.library.read()).library);
  return {
    progress: up.progress,
    received: pulled.received,
    held: pulled.held,
    sent: pushed.sent,
    imagesIn,
    imagesOut: up.count,
    imagesTooLarge: up.progress.imagesTooLarge ?? 0
  };
}

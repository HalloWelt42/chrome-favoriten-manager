/**
 * Zugriff auf die Bibliothek. Einziger Ort, der sie liest und schreibt.
 *
 * - Jede Änderung läuft über mutate(): unter einer browserweiten Sperre (Web Locks) wird
 *   der aktuelle Stand gelesen, geändert, geprüft und als Ganzes geschrieben. Dadurch
 *   gehen keine Änderungen verloren, wenn mehrere Tabs, das Popup und der Service Worker
 *   gleichzeitig schreiben.
 * - Vor riskanten Vorgängen und regelmäßig entsteht ein Sicherungsstand.
 * - Beim ersten Start werden Altdaten übernommen; vorher wird ihr Rohzustand gesichert.
 * - Jede Änderung wird für den Sync gestempelt (sync/state.ts); Bibliothek und Sync-Zustand
 *   werden in einem Zug geschrieben, damit sie nie auseinanderlaufen.
 */
import { newId } from '../domain/ids';
import { SCHEMA_VERSION, type Library } from '../domain/types';
import { normalizeSyncState, trackChanges, type SyncState } from '../sync/state';
import type { AssetStore } from './assets';
import type { KeyValueStore } from './keyValue';
import { convertLegacy, hasLegacyData, LEGACY_KEYS, type LegacyData } from './legacy';
import { isObj, normalizeLibrary } from './normalize';
import {
  AUTO_SNAPSHOT_INTERVAL_MS,
  createSnapshot,
  lastSnapshotTime,
  pruneSnapshots,
  type SnapshotPayload,
  type SnapshotReason
} from './snapshots';

export const LIBRARY_KEY = 'library';
export const SYNC_KEY = 'sync';
const LOCK_NAME = 'favgrid-library';

export interface SnapshotService {
  create(reason: SnapshotReason, payload: SnapshotPayload): Promise<unknown>;
  lastTime(reason: SnapshotReason): Promise<number>;
  prune(): Promise<unknown>;
}

export const idbSnapshotService: SnapshotService = {
  create: (reason, payload) => createSnapshot(reason, payload),
  lastTime: (reason) => lastSnapshotTime(reason),
  prune: () => pruneSnapshots()
};

export type LockRunner = <T>(fn: () => Promise<T>) => Promise<T>;

/** Browserweite Sperre über Web Locks; ohne diese API eine Warteschlange je Kontext. */
export function createLock(): LockRunner {
  let chain: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request(LOCK_NAME, fn) as Promise<T>;
    }
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
}

export interface RepositoryOptions {
  kv: KeyValueStore;
  assets: AssetStore;
  snapshots: SnapshotService;
  defaultGroupName: () => string;
  /** Füllt eine ganz neue Sammlung (erster Start ohne Altdaten), etwa mit Startfavoriten. */
  seedNew?: (library: Library, now: number) => void;
  now?: () => number;
  lock?: LockRunner;
}

export interface MutateOptions {
  /** Erzwingt vorher einen Sicherungsstand mit diesem Grund. */
  snapshot?: SnapshotReason;
  /** Kein automatischer Stand (z. B. für Besuchszähler). */
  quiet?: boolean;
}

export type LibraryListener = (library: Library) => void;

export class LibraryRepository {
  private readonly now: () => number;
  private readonly lock: LockRunner;
  /** Rohzustand des älteren Schemas ist in diesem Kontext schon gesichert. */
  private upgradeSaved = false;

  constructor(private readonly options: RepositoryOptions) {
    this.now = options.now ?? Date.now;
    this.lock = options.lock ?? createLock();
  }

  /** Liest die Bibliothek; übernimmt beim ersten Mal Altdaten oder legt eine leere an. */
  async load(): Promise<Library> {
    const stored = await this.options.kv.get([LIBRARY_KEY]);
    if (stored[LIBRARY_KEY] !== undefined) return this.normalize(stored[LIBRARY_KEY]);
    return this.lock(() => this.loadLocked());
  }

  /** Nur unter der Sperre aufrufen (Web Locks sind nicht wiedereintrittsfähig). */
  private async loadLocked(): Promise<Library> {
    return (await this.readLocked()).library;
  }

  /**
   * Liest Bibliothek und Sync-Zustand in einem Zug. Liegt die Bibliothek beschädigt oder in
   * einem älteren Schema vor, wird ihr Rohzustand gesichert, bevor sie je überschrieben wird.
   */
  private async readLocked(): Promise<{ library: Library; sync: SyncState }> {
    const stored = await this.options.kv.get([LIBRARY_KEY, SYNC_KEY]);
    const sync = normalizeSyncState(stored[SYNC_KEY], newId);
    const raw = stored[LIBRARY_KEY];
    if (raw !== undefined) {
      if (!isObj(raw) || !Array.isArray(raw.favorites) || !Array.isArray(raw.groups)) {
        await this.options.snapshots.create('damaged', { kind: 'stored', data: raw });
      } else if (raw.schemaVersion !== SCHEMA_VERSION && !this.upgradeSaved) {
        await this.options.snapshots.create('migration', { kind: 'stored', data: raw });
        this.upgradeSaved = true;
      }
      return { library: this.normalize(raw), sync };
    }
    return { library: await this.createLocked(), sync };
  }

  /** Erster Start: Altdaten übernehmen (vorher roh sichern) oder neu beginnen (seedNew, etwa Startfavoriten). */
  private async createLocked(): Promise<Library> {
    const legacy = (await this.options.kv.get(LEGACY_KEYS)) as LegacyData;
    let library: Library;
    if (hasLegacyData(legacy)) {
      await this.options.snapshots.create('migration', { kind: 'legacy', data: legacy });
      library = await convertLegacy(legacy, this.options.assets, this.options.defaultGroupName(), this.now());
    } else {
      library = this.normalize(undefined);
      this.options.seedNew?.(library, this.now());
    }
    await this.options.kv.set({ [LIBRARY_KEY]: library });
    return library;
  }

  /**
   * Ändert die Bibliothek atomar. fn bekommt eine frische Arbeitskopie und darf sie direkt
   * verändern; ihr Rückgabewert wird durchgereicht.
   */
  async mutate<T>(fn: (draft: Library) => T, options: MutateOptions = {}): Promise<{ result: T; library: Library }> {
    return this.lock(async () => {
      const { library: current, sync } = await this.readLocked();
      await this.snapshotIfDue(current, options);
      const draft = structuredClone(current);
      const result = fn(draft);
      const library = this.normalize({ ...draft, updatedAt: this.now() });
      await this.options.kv.set({ [LIBRARY_KEY]: library, [SYNC_KEY]: trackChanges(sync, current, library, this.now()) });
      return { result, library };
    });
  }

  /** Bibliothek und Sync-Zustand gemeinsam, unter der Sperre gelesen (für den Abgleich). */
  async readWithSync(): Promise<{ library: Library; sync: SyncState }> {
    return this.lock(() => this.readLocked());
  }

  /**
   * Führt fremde Änderungen ein. fn bekommt Bibliothek und Sync-Zustand und liefert beides
   * zusammengeführt (oder null, wenn sich nichts ändert). Fremde Stempel bleiben, wie sie
   * sind; nur was das Normalisieren danach noch ändert, stempelt dieses Gerät als eigene
   * Änderung.
   */
  async mergeRemote(
    fn: (library: Library, sync: SyncState) => { library: Library; sync: SyncState } | null,
    options: { snapshot?: boolean } = {}
  ): Promise<Library> {
    return this.lock(async () => {
      const { library: current, sync } = await this.readLocked();
      const merged = fn(structuredClone(current), sync);
      if (!merged) return current;
      if (options.snapshot) {
        await this.options.snapshots.create('before-sync', { kind: 'library', library: current });
        await this.options.snapshots.prune();
      }
      const library = this.normalize({ ...merged.library, updatedAt: this.now() });
      await this.options.kv.set({ [LIBRARY_KEY]: library, [SYNC_KEY]: trackChanges(merged.sync, merged.library, library, this.now()) });
      return library;
    });
  }

  /** Ersetzt die ganze Bibliothek (Import, Wiederherstellen); vorher immer ein Sicherungsstand. */
  async replace(next: unknown, reason: SnapshotReason): Promise<Library> {
    const { library } = await this.mutate(
      (draft) => {
        const normalized = this.normalize(next);
        Object.assign(draft, normalized);
      },
      { snapshot: reason }
    );
    return library;
  }

  /** Führt fn unter derselben Sperre aus wie alle Änderungen (z. B. das Aufräumen). */
  exclusive<T>(fn: (library: Library) => Promise<T>): Promise<T> {
    return this.lock(async () => fn(await this.loadLocked()));
  }

  /** Legt sofort einen Sicherungsstand des aktuellen Zustands an. */
  async snapshotNow(reason: SnapshotReason): Promise<void> {
    const current = await this.load();
    await this.options.snapshots.create(reason, { kind: 'library', library: current });
  }

  subscribe(listener: LibraryListener): () => void {
    return this.options.kv.onChanged((changes) => {
      const change = changes[LIBRARY_KEY];
      if (change?.newValue !== undefined) listener(this.normalize(change.newValue));
    });
  }

  private normalize(raw: unknown): Library {
    return normalizeLibrary(raw, this.options.defaultGroupName(), this.now());
  }

  private async snapshotIfDue(current: Library, options: MutateOptions): Promise<void> {
    if (options.snapshot) {
      await this.options.snapshots.create(options.snapshot, { kind: 'library', library: current });
      await this.options.snapshots.prune();
      return;
    }
    if (options.quiet) return;
    const last = await this.options.snapshots.lastTime('auto');
    if (this.now() - last < AUTO_SNAPSHOT_INTERVAL_MS) return;
    await this.options.snapshots.create('auto', { kind: 'library', library: current });
    await this.options.snapshots.prune();
  }
}

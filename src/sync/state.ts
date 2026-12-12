/**
 * Sync-Zustand dieses Geräts und das Erkennen lokaler Änderungen.
 *
 * Jedes Feld eines Datensatzes hat einen Stempel (HLC). Gespeichert werden nur Stempel, die
 * seit Beginn der Aufzeichnung entstanden sind; ältere Felder gelten als so alt wie die letzte
 * Änderung ihres Datensatzes (updatedAt), Einstellungen als uralt. Ändert sich ein Datensatz
 * zum ersten Mal, werden die Stempel seiner übrigen Felder festgeschrieben, damit sie nicht
 * mit dem neuen updatedAt "jünger" werden.
 *
 * Endgültig gelöschte Datensätze hinterlassen einen Grabstein. Besuche zählt jedes Gerät
 * für sich; die Summe ist der Besuchszähler. Zählstände aus der Zeit vor dem Sync gehören
 * dem Gerät "base", damit zwei Geräte aus derselben Sicherung sie nicht doppelt zählen.
 */
import type { Favorite, Library } from '../domain/types';
import { formatHlc, ORIGIN, tick, type Clock, type Hlc } from './hlc';
import { recordKey, sameValue, splitKey, toRecords, type RecordKey, type SyncRecord } from './records';

export const SYNC_STATE_VERSION = 1;
export const BASE_NODE = 'base';
/** Pseudofeld für den Stempel der eigenen Besuchszählung. */
export const VISITS_FIELD = '#visits';

export interface SyncState {
  version: typeof SYNC_STATE_VERSION;
  /** Kennung dieses Geräts, Teil jedes Stempels. */
  node: string;
  clock: Clock;
  stamps: Record<RecordKey, Record<string, Hlc>>;
  tombstones: Record<RecordKey, Hlc>;
  /** Besuche je Favorit und Gerät. */
  visits: Record<string, Record<string, number>>;
}

export function createSyncState(node: string): SyncState {
  return { version: SYNC_STATE_VERSION, node, clock: { ms: 0, counter: 0 }, stamps: {}, tombstones: {}, visits: {} };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function stringMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (isObj(raw)) for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') out[k] = v;
  return out;
}

/** Liest einen gespeicherten Zustand; fehlt er oder ist er kaputt, beginnt ein neuer. */
export function normalizeSyncState(raw: unknown, newNode: () => string): SyncState {
  if (!isObj(raw) || raw.version !== SYNC_STATE_VERSION || typeof raw.node !== 'string' || !raw.node) return createSyncState(newNode());
  const clock = isObj(raw.clock) ? raw.clock : {};
  const stamps: SyncState['stamps'] = {};
  if (isObj(raw.stamps)) for (const [key, fields] of Object.entries(raw.stamps)) stamps[key] = stringMap(fields);
  const visits: SyncState['visits'] = {};
  if (isObj(raw.visits)) {
    for (const [id, counts] of Object.entries(raw.visits)) {
      if (!isObj(counts)) continue;
      const clean: Record<string, number> = {};
      for (const [node, n] of Object.entries(counts)) if (typeof n === 'number' && n >= 0) clean[node] = Math.trunc(n);
      visits[id] = clean;
    }
  }
  return {
    version: SYNC_STATE_VERSION,
    node: raw.node,
    clock: { ms: typeof clock.ms === 'number' ? clock.ms : 0, counter: typeof clock.counter === 'number' ? clock.counter : 0 },
    stamps,
    tombstones: stringMap(raw.tombstones),
    visits
  };
}

/** Stempel eines Felds, das seit Beginn der Aufzeichnung nicht geändert wurde. */
export function implicitStamp(record: SyncRecord): Hlc {
  return record.kind === 'settings' ? ORIGIN : formatHlc(record.updatedAt, 0, '0');
}

export function fieldStamp(state: SyncState, key: RecordKey, record: SyncRecord, field: string): Hlc {
  return state.stamps[key]?.[field] ?? implicitStamp(record);
}

/** Jüngster Stempel eines Datensatzes; entscheidet gegen einen Grabstein. */
export function recordStamp(state: SyncState, key: RecordKey, record: SyncRecord): Hlc {
  let newest = implicitStamp(record);
  for (const [field, stamp] of Object.entries(state.stamps[key] ?? {})) if (field !== VISITS_FIELD && stamp > newest) newest = stamp;
  return newest;
}

/** Stempel aller Felder festschreiben, bevor einzelne neu gestempelt werden. */
export function materialize(state: SyncState, key: RecordKey, record: SyncRecord): Record<string, Hlc> {
  const own = { ...(state.stamps[key] ?? {}) };
  const implicit = implicitStamp(record);
  for (const field of Object.keys(record.fields)) own[field] ??= implicit;
  return own;
}

export function visitCounts(state: SyncState, fav: Pick<Favorite, 'id' | 'visitCount'>): Record<string, number> {
  return state.visits[fav.id] ?? { [BASE_NODE]: fav.visitCount };
}

export function visitTotal(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, n) => sum + n, 0);
}

/** Besuchszähler aller Favoriten, auch der im Papierkorb. */
export function visitCountsOf(lib: Library): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (f: Favorite): void => void counts.set(f.id, f.visitCount);
  lib.favorites.forEach(add);
  for (const e of lib.trash) {
    if (e.kind === 'favorite') add(e.favorite);
    else e.favorites.forEach(add);
  }
  return counts;
}

/**
 * Vergleicht den Stand vor und nach einer lokalen Änderung und stempelt, was sich geändert
 * hat. Alle Änderungen eines Vorgangs bekommen denselben Stempel. Liefert einen neuen
 * Zustand; der alte bleibt unverändert.
 */
export function trackChanges(state: SyncState, before: Library, after: Library, now: number): SyncState {
  const next: SyncState = { ...state, stamps: { ...state.stamps }, tombstones: { ...state.tombstones }, visits: { ...state.visits } };
  let stamp: Hlc | null = null;
  const stampNow = (): Hlc => {
    if (stamp === null) {
      const result = tick(next.clock, now, next.node);
      next.clock = result.clock;
      stamp = result.stamp;
    }
    return stamp;
  };

  const previous = toRecords(before);
  const current = toRecords(after);
  for (const [key, record] of current) {
    const old = previous.get(key);
    if (!old) {
      const own: Record<string, Hlc> = {};
      for (const field of Object.keys(record.fields)) own[field] = stampNow();
      next.stamps[key] = own;
      delete next.tombstones[key];
      continue;
    }
    const changed = Object.keys(record.fields).filter((field) => !sameValue(record.fields[field], old.fields[field]));
    if (changed.length === 0) continue;
    const own = materialize(next, key, old);
    for (const field of changed) own[field] = stampNow();
    next.stamps[key] = own;
  }
  for (const key of previous.keys()) {
    if (current.has(key)) continue;
    next.tombstones[key] = stampNow();
    delete next.stamps[key];
    const { kind, id } = splitKey(key);
    if (kind === 'favorite') delete next.visits[id];
  }

  const beforeVisits = visitCountsOf(before);
  for (const [id, count] of visitCountsOf(after)) {
    const delta = count - (beforeVisits.get(id) ?? count);
    // Zähler wachsen nur; ein kleinerer Stand (Wiederherstellen) gleicht sich beim nächsten Abgleich an.
    if (delta <= 0) continue;
    const counts = { ...visitCounts(next, { id, visitCount: count - delta }) };
    counts[next.node] = (counts[next.node] ?? 0) + delta;
    next.visits[id] = counts;
    const key = recordKey('favorite', id);
    next.stamps[key] = { ...(next.stamps[key] ?? {}), [VISITS_FIELD]: stampNow() };
  }
  return next;
}

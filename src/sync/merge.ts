/**
 * Austausch von Änderungen zwischen Geräten, unabhängig vom Transport.
 *
 * Regeln beim Zusammenführen:
 * - Je Feld gewinnt der jüngere Stempel. Ändert ein Gerät den Namen und ein anderes die
 *   Gruppe, bleiben beide Änderungen.
 * - Ein Grabstein löscht einen Datensatz, wenn er jünger ist als dessen jüngstes Feld.
 *   Eine spätere Änderung holt einen gelöschten Datensatz zurück (Ändern schlägt Löschen,
 *   damit nichts still verloren geht).
 * - Besuche: je Gerät der größere Zählstand, der Zähler ist die Summe.
 *
 * collectChanges und applyChanges sind reine Funktionen; die Datenschicht speichert danach
 * Bibliothek und Zustand gemeinsam.
 */
import type { Library } from '../domain/types';
import { later, ORIGIN, receive, hlcTime, type Hlc } from './hlc';
import { fromRecords, splitKey, toRecords, type RecordKey, type SyncRecord } from './records';
import { fieldStamp, materialize, recordStamp, visitCounts, visitCountsOf, visitTotal, VISITS_FIELD, type SyncState } from './state';

export interface FieldChange {
  key: RecordKey;
  field: string;
  value: unknown;
  stamp: Hlc;
}

export interface TombstoneChange {
  key: RecordKey;
  stamp: Hlc;
}

export interface VisitChange {
  id: string;
  counts: Record<string, number>;
}

export interface ChangeSet {
  fields: FieldChange[];
  tombstones: TombstoneChange[];
  visits: VisitChange[];
}

/** Alles, was jünger ist als `since`; ohne Marke der ganze Bestand. */
export function collectChanges(state: SyncState, lib: Library, since: Hlc | null): ChangeSet {
  const newer = (stamp: Hlc): boolean => since === null || stamp > since;
  const changes: ChangeSet = { fields: [], tombstones: [], visits: [] };
  const localVisits = visitCountsOf(lib);
  for (const [key, record] of toRecords(lib)) {
    for (const [field, value] of Object.entries(record.fields)) {
      const stamp = fieldStamp(state, key, record, field);
      if (newer(stamp)) changes.fields.push({ key, field, value, stamp });
    }
    if (record.kind !== 'favorite') continue;
    const visitStamp = state.stamps[key]?.[VISITS_FIELD];
    if (since === null || (visitStamp !== undefined && newer(visitStamp))) {
      changes.visits.push({ id: record.id, counts: visitCounts(state, { id: record.id, visitCount: localVisits.get(record.id) ?? 0 }) });
    }
  }
  for (const [key, stamp] of Object.entries(state.tombstones)) if (newer(stamp)) changes.tombstones.push({ key, stamp });
  return changes;
}

export interface MergeResult {
  library: Library;
  state: SyncState;
  /** Wie viele Felder, Löschungen und Zählstände sich lokal geändert haben. */
  applied: number;
}

/** Führt fremde Änderungen ein. Das Ergebnis gehört danach noch durch normalizeLibrary. */
export function applyChanges(lib: Library, state: SyncState, changes: ChangeSet): MergeResult {
  const records = toRecords(lib);
  const localVisits = visitCountsOf(lib);
  const next: SyncState = { ...state, stamps: { ...state.stamps }, tombstones: { ...state.tombstones }, visits: { ...state.visits } };
  let newest: Hlc = ORIGIN;
  let applied = 0;

  for (const { key, stamp } of changes.tombstones) {
    newest = later(newest, stamp);
    next.tombstones[key] = later(next.tombstones[key] ?? ORIGIN, stamp);
    const local = records.get(key);
    if (local && recordStamp(next, key, local) < stamp) {
      records.delete(key);
      delete next.stamps[key];
      applied += 1;
    }
  }

  const byRecord = new Map<RecordKey, FieldChange[]>();
  for (const change of changes.fields) byRecord.set(change.key, [...(byRecord.get(change.key) ?? []), change]);
  for (const [key, list] of byRecord) {
    const tombstone = next.tombstones[key];
    let record = records.get(key);
    if (!record) {
      const youngest = list.reduce((max, c) => later(max, c.stamp), ORIGIN);
      if (tombstone !== undefined && youngest <= tombstone) continue;
      const { kind, id } = splitKey(key);
      record = { kind, id, fields: {}, updatedAt: 0 } satisfies SyncRecord;
      records.set(key, record);
      next.stamps[key] = {};
    }
    const own = materialize(next, key, record);
    let changed = false;
    for (const change of list) {
      newest = later(newest, change.stamp);
      const current = own[change.field] ?? fieldStamp(next, key, record, change.field);
      if (change.stamp <= current && change.field in record.fields) continue;
      record.fields[change.field] = change.value;
      own[change.field] = change.stamp;
      record.updatedAt = Math.max(record.updatedAt, hlcTime(change.stamp));
      changed = true;
      applied += 1;
    }
    if (!changed) continue;
    next.stamps[key] = own;
    if (tombstone !== undefined && recordStamp(next, key, record) > tombstone) delete next.tombstones[key];
  }

  for (const { id, counts } of changes.visits) {
    if (!records.has(`favorite:${id}`)) continue;
    const mine = { ...visitCounts(next, { id, visitCount: localVisits.get(id) ?? 0 }) };
    let changed = false;
    for (const [node, count] of Object.entries(counts)) {
      if (count > (mine[node] ?? 0)) {
        mine[node] = count;
        changed = true;
      }
    }
    if (!changed) continue;
    next.visits[id] = mine;
    applied += 1;
  }

  next.clock = receive(next.clock, newest);
  const library = fromRecords(records.values(), lib, (id) => {
    const counts = next.visits[id];
    return counts ? visitTotal(counts) : (localVisits.get(id) ?? 0);
  });
  return { library, state: next, applied };
}

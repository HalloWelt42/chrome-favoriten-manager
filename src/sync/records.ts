/**
 * Sicht des Syncs auf die Bibliothek: eine flache Menge von Datensätzen mit Feldern.
 *
 * Favoriten und Gruppen sind je ein Datensatz, die Einstellungen einer. Der Papierkorb ist
 * kein eigener Datensatz, sondern das Feld trashedAt: Ein einzeln gelöschter Favorit trägt
 * seinen Löschzeitpunkt, eine gelöschte Gruppe ebenso; ihre Favoriten bleiben unmarkiert
 * und liegen mit ihr im Papierkorb. toRecords und fromRecords bilden das in beide Richtungen
 * ab, die Domäne bleibt davon unberührt.
 *
 * Welche Felder ein Datensatz hat, steht nur hier. Nicht übertragen werden Gerätedinge
 * (Prüfzeitpunkt der Icon-Suche, Schriftgröße, zuletzt geöffnete Gruppe) und der
 * Besuchszähler, der als Zähler je Gerät eigens zusammengeführt wird (siehe state.ts).
 */
import { SCHEMA_VERSION, type Favorite, type Group, type IconChoice, type Library, type Settings, type TrashEntry } from '../domain/types';

export type RecordKind = 'favorite' | 'group' | 'settings';
/** "<art>:<kennung>", etwa "favorite:3f2a...". */
export type RecordKey = string;
export type FieldValues = Record<string, unknown>;

export interface SyncRecord {
  kind: RecordKind;
  id: string;
  fields: FieldValues;
  /** Lokaler Änderungszeitpunkt; Grundlage für Stempel aus der Zeit vor dem Sync. */
  updatedAt: number;
}

export const SETTINGS_ID = 'settings';

export const FAVORITE_FIELDS = [
  'url',
  'alias',
  'description',
  'tags',
  'groupId',
  'order',
  'icon',
  'source',
  'createdAt',
  'lastVisited',
  'archivedAt',
  'trashedAt'
] as const;

export const GROUP_FIELDS = ['name', 'icon', 'color', 'order', 'isDefault', 'createdAt', 'trashedAt'] as const;

/** Einstellungen, die je Gerät gelten und nie übertragen werden. */
export const LOCAL_SETTINGS: readonly string[] = ['uiScale', 'startup.lastGroupId', 'icons.hintDismissed'];

export const recordKey = (kind: RecordKind, id: string): RecordKey => `${kind}:${id}`;

export function splitKey(key: RecordKey): { kind: RecordKind; id: string } {
  const at = key.indexOf(':');
  return { kind: key.slice(0, at) as RecordKind, id: key.slice(at + 1) };
}

/** Gleichheit von Feldwerten (JSON-fähige Werte mit fester Schlüsselreihenfolge). */
export const sameValue = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

// -- Bibliothek -> Datensätze --------------------------------------------------------

/** Icon ohne den gerätebezogenen Prüfzeitpunkt der automatischen Suche. */
function syncedIcon(icon: IconChoice): unknown {
  return icon.mode === 'auto' ? { mode: 'auto', ref: icon.ref, origin: icon.origin } : icon;
}

function favoriteRecord(fav: Favorite, trashedAt: number | null): SyncRecord {
  const fields: FieldValues = {};
  for (const field of FAVORITE_FIELDS) {
    if (field === 'trashedAt') fields[field] = trashedAt;
    else if (field === 'icon') fields[field] = syncedIcon(fav.icon);
    else fields[field] = fav[field];
  }
  return { kind: 'favorite', id: fav.id, fields, updatedAt: fav.updatedAt };
}

function groupRecord(group: Group, trashedAt: number | null): SyncRecord {
  const fields: FieldValues = {};
  for (const field of GROUP_FIELDS) fields[field] = field === 'trashedAt' ? trashedAt : group[field];
  return { kind: 'group', id: group.id, fields, updatedAt: group.updatedAt };
}

/** Einstellungen als Felder "bereich.name"; tiefere Objekte sind ein Wert. */
function settingsRecord(settings: Settings, updatedAt: number): SyncRecord {
  const fields: FieldValues = {};
  for (const [key, value] of Object.entries(settings)) {
    if (isPlainObject(value)) {
      for (const [sub, subValue] of Object.entries(value)) fields[`${key}.${sub}`] = subValue;
    } else fields[key] = value;
  }
  for (const local of LOCAL_SETTINGS) delete fields[local];
  return { kind: 'settings', id: SETTINGS_ID, fields, updatedAt };
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function toRecords(lib: Library): Map<RecordKey, SyncRecord> {
  const records = new Map<RecordKey, SyncRecord>();
  const put = (record: SyncRecord): void => void records.set(recordKey(record.kind, record.id), record);
  put(settingsRecord(lib.settings, lib.updatedAt));
  for (const group of lib.groups) put(groupRecord(group, null));
  for (const fav of lib.favorites) put(favoriteRecord(fav, null));
  for (const entry of lib.trash) {
    // Vom Abgleich Entferntes gibt es nur hier; es geht nicht wieder hinaus.
    if (entry.removedBySync) continue;
    if (entry.kind === 'favorite') put(favoriteRecord(entry.favorite, entry.deletedAt));
    else {
      put(groupRecord(entry.group, entry.deletedAt));
      for (const fav of entry.favorites) put(favoriteRecord(fav, null));
    }
  }
  return records;
}

// -- Datensätze -> Bibliothek --------------------------------------------------------

function withIcon(raw: unknown, local: Favorite | undefined): IconChoice {
  const icon = raw as IconChoice;
  if (icon?.mode !== 'auto') return icon;
  const checkedAt = local?.icon.mode === 'auto' && local.icon.ref === icon.ref ? local.icon.checkedAt : null;
  return { mode: 'auto', ref: icon.ref ?? null, origin: icon.origin ?? null, checkedAt };
}

function applySettings(base: Settings, fields: FieldValues): Settings {
  const settings = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [path, value] of Object.entries(fields)) {
    if (LOCAL_SETTINGS.includes(path)) continue;
    const [key, sub] = path.split('.') as [string, string | undefined];
    if (sub === undefined) settings[key] = value;
    else settings[key] = { ...(isPlainObject(settings[key]) ? settings[key] : {}), [sub]: value };
  }
  return settings as unknown as Settings;
}

/**
 * Baut die Bibliothek aus den Datensätzen. Was der Sync nicht kennt (Gerätedinge), kommt aus
 * der lokalen Bibliothek. Das Ergebnis geht danach noch durch normalizeLibrary.
 */
export function fromRecords(records: Iterable<SyncRecord>, local: Library, visitCount: (id: string) => number): Library {
  const localFavorites = new Map<string, Favorite>();
  for (const f of local.favorites) localFavorites.set(f.id, f);
  for (const e of local.trash) {
    if (e.kind === 'favorite') localFavorites.set(e.favorite.id, e.favorite);
    else for (const f of e.favorites) localFavorites.set(f.id, f);
  }

  let settings = local.settings;
  const groups: { group: Group; trashedAt: number | null }[] = [];
  const favorites: { favorite: Favorite; trashedAt: number | null }[] = [];
  for (const record of records) {
    const f = record.fields;
    if (record.kind === 'settings') settings = applySettings(local.settings, f);
    else if (record.kind === 'group') {
      groups.push({
        group: {
          id: record.id,
          name: f.name as string,
          icon: f.icon as string,
          color: f.color as string,
          order: f.order as string,
          isDefault: f.isDefault as boolean,
          createdAt: f.createdAt as number,
          updatedAt: record.updatedAt
        },
        trashedAt: (f.trashedAt as number | null) ?? null
      });
    } else {
      const previous = localFavorites.get(record.id);
      favorites.push({
        favorite: {
          id: record.id,
          url: f.url as string,
          alias: f.alias as string,
          description: f.description as string,
          tags: f.tags as string[],
          groupId: f.groupId as string,
          order: f.order as string,
          icon: withIcon(f.icon, previous),
          source: f.source as Favorite['source'],
          createdAt: f.createdAt as number,
          updatedAt: record.updatedAt,
          visitCount: visitCount(record.id),
          lastVisited: (f.lastVisited as number | null) ?? null,
          archivedAt: (f.archivedAt as number | null) ?? null
        },
        trashedAt: (f.trashedAt as number | null) ?? null
      });
    }
  }

  const trashedGroups = new Map<string, TrashEntry & { kind: 'group' }>();
  for (const { group, trashedAt } of groups) {
    if (trashedAt !== null) trashedGroups.set(group.id, { id: group.id, kind: 'group', deletedAt: trashedAt, group, favorites: [] });
  }
  const trash: TrashEntry[] = [...trashedGroups.values()];
  const active: Favorite[] = [];
  for (const { favorite, trashedAt } of favorites) {
    if (trashedAt !== null) trash.push({ id: favorite.id, kind: 'favorite', deletedAt: trashedAt, favorite });
    else if (trashedGroups.has(favorite.groupId)) trashedGroups.get(favorite.groupId)!.favorites.push(favorite);
    else active.push(favorite);
  }
  // Vom Abgleich Entferntes bleibt, solange der Datensatz nicht anderswo neu entstanden ist.
  const known = new Set([...groups.map((g) => g.group.id), ...favorites.map((f) => f.favorite.id)]);
  for (const entry of local.trash) {
    if (!entry.removedBySync || known.has(entry.id)) continue;
    if (entry.kind === 'group') trash.push({ ...entry, favorites: entry.favorites.filter((f) => !known.has(f.id)) });
    else trash.push(entry);
  }
  trash.sort((a, b) => b.deletedAt - a.deletedAt);

  return {
    schemaVersion: SCHEMA_VERSION,
    settings,
    groups: groups.filter((g) => g.trashedAt === null).map((g) => g.group),
    favorites: active,
    trash,
    updatedAt: local.updatedAt
  };
}

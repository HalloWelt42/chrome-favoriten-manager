/**
 * Rückfrage bei großen Schüben: Bringt ein Abgleich mehr als REVIEW_THRESHOLD Änderungen an
 * Favoriten und Gruppen, wird nichts übernommen, bis jemand zustimmt. Aufrufe (Zähler und
 * zuletzt geöffnet) und Einstellungen zählen nicht mit.
 */
import { favoriteName } from '../domain/views';
import type { Library } from '../domain/types';
import { recordKey, toRecords, sameValue, type RecordKey, type SyncRecord } from './records';

/** Mehr eingehende Änderungen als diese warten auf Zustimmung. */
export const REVIEW_THRESHOLD = 10;

/** Felder, die nur Nutzung spiegeln und keine Rückfrage auslösen. */
const USAGE_FIELDS = new Set(['lastVisited']);

export interface ReviewItem {
  kind: 'favorite' | 'group';
  id: string;
  name: string;
  /** Adresse eines Favoriten; bei Gruppen leer. */
  detail: string;
  /** Zeichen und Farbe einer Gruppe. */
  icon?: string;
  color?: string;
}

export interface ReviewSummary {
  added: ReviewItem[];
  changed: ReviewItem[];
  removed: ReviewItem[];
}

/** Ein zurückgehaltener Schub: bis zu welchem Block er reicht und was er ändern würde. */
export interface SyncReview extends ReviewSummary {
  upTo: number;
  createdAt: number;
}

export const reviewSize = (r: ReviewSummary): number => r.added.length + r.changed.length + r.removed.length;

function item(record: SyncRecord): ReviewItem {
  const f = record.fields;
  if (record.kind === 'group') {
    return { kind: 'group', id: record.id, name: String(f.name ?? ''), detail: '', icon: String(f.icon ?? ''), color: String(f.color ?? '') };
  }
  const url = String(f.url ?? '');
  return { kind: 'favorite', id: record.id, name: favoriteName({ alias: String(f.alias ?? ''), url } as Parameters<typeof favoriteName>[0]), detail: url };
}

/** Was sichtbar ist: Favoriten und Gruppen außerhalb des Papierkorbs (auch nicht mit ihrer Gruppe). */
function visibleKeys(lib: Library): Set<RecordKey> {
  return new Set([...lib.groups.map((g) => recordKey('group', g.id)), ...lib.favorites.map((f) => recordKey('favorite', f.id))]);
}

/**
 * Was ein Abgleich an Favoriten und Gruppen ändern würde, Stand vorher gegen nachher. Verschwindet
 * eine Gruppe, zählt jeder ihrer Favoriten mit: Er fehlt danach genauso.
 */
export function reviewOf(before: Library, after: Library): ReviewSummary {
  const old = toRecords(before);
  const now = toRecords(after);
  const wasVisible = visibleKeys(before);
  const isVisible = visibleKeys(after);
  const summary: ReviewSummary = { added: [], changed: [], removed: [] };
  for (const key of new Set([...wasVisible, ...isVisible])) {
    const a = old.get(key);
    const b = now.get(key);
    if (isVisible.has(key) && !wasVisible.has(key)) summary.added.push(item(b!));
    else if (wasVisible.has(key) && !isVisible.has(key)) summary.removed.push(item(b ?? a!));
    else if (a && b && Object.keys(b.fields).some((field) => !USAGE_FIELDS.has(field) && !sameValue(a.fields[field], b.fields[field]))) {
      summary.changed.push(item(b));
    }
  }
  return summary;
}

/**
 * Bibliothek: alle Favoriten als Liste mit Filtern, Textsuche und Sortierung. Ohne Seiteneffekte.
 * "Alle" zeigt auch archivierte; jeder andere Filter außer "Archiv" nur aktive.
 */
import { byOrder } from './order';
import { favoriteName } from './views';
import type { Favorite, Group, Library } from './types';
import { duplicateKey, isPrivateHost } from './urls';

export const LIBRARY_FILTERS = ['all', 'home', 'never', 'duplicate', 'noIcon', 'http', 'archived'] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

export const LIBRARY_SORT_KEYS = ['name', 'url', 'group', 'visits', 'lastVisited', 'createdAt'] as const;
export type LibrarySortKey = (typeof LIBRARY_SORT_KEYS)[number];
export interface LibrarySort {
  key: LibrarySortKey;
  descending: boolean;
}

/** Natürliche Richtung je Spalte: Zahlen und Zeiten absteigend, Texte aufsteigend. */
export const DEFAULT_DESCENDING: Record<LibrarySortKey, boolean> = {
  name: false,
  url: false,
  group: false,
  visits: true,
  lastVisited: true,
  createdAt: true
};

/** Einmal je Bibliotheksstand berechnete Merkmale, die Filter und Status brauchen. */
export interface LibraryFacts {
  duplicates: Set<string>;
  groups: Map<string, Group>;
}

export function libraryFacts(lib: Library): LibraryFacts {
  const byKey = new Map<string, string[]>();
  for (const f of lib.favorites) {
    const key = duplicateKey(f.url);
    byKey.set(key, [...(byKey.get(key) ?? []), f.id]);
  }
  const duplicates = new Set<string>();
  for (const ids of byKey.values()) if (ids.length > 1) for (const id of ids) duplicates.add(id);
  return { duplicates, groups: new Map(lib.groups.map((g) => [g.id, g])) };
}

/** Unverschlüsselte Adresse im öffentlichen Netz (im Heimnetz ist http üblich). */
export function isPlainHttp(fav: Favorite): boolean {
  return /^http:\/\//i.test(fav.url) && !isPrivateHost(fav.url);
}

function matchesFilter(fav: Favorite, filter: LibraryFilter, facts: LibraryFacts): boolean {
  if (filter === 'all') return true;
  if (filter === 'archived') return fav.archivedAt !== null;
  if (fav.archivedAt !== null) return false;
  switch (filter) {
    case 'home':
      return /^https?:\/\//i.test(fav.url) && isPrivateHost(fav.url);
    case 'never':
      return fav.visitCount === 0;
    case 'duplicate':
      return facts.duplicates.has(fav.id);
    case 'noIcon':
      return fav.icon.ref === null;
    case 'http':
      return isPlainHttp(fav);
  }
}

export function filterCounts(lib: Library, facts: LibraryFacts): Record<LibraryFilter, number> {
  const counts = Object.fromEntries(LIBRARY_FILTERS.map((f) => [f, 0])) as Record<LibraryFilter, number>;
  for (const fav of lib.favorites) for (const filter of LIBRARY_FILTERS) if (matchesFilter(fav, filter, facts)) counts[filter] += 1;
  return counts;
}

function matchesText(fav: Favorite, terms: string[], facts: LibraryFacts): boolean {
  if (terms.length === 0) return true;
  const hay = [favoriteName(fav), fav.url, fav.description, ...fav.tags, facts.groups.get(fav.groupId)?.name ?? ''].join(' ').toLowerCase();
  return terms.every((term) => hay.includes(term));
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
/** Favoriten ohne bekannte Gruppe sortieren nach allen Gruppen. */
const NO_GROUP = { id: '\uffff', order: '\uffff' };

function compare(a: Favorite, b: Favorite, key: LibrarySortKey, facts: LibraryFacts): number {
  switch (key) {
    case 'name':
      return collator.compare(favoriteName(a), favoriteName(b));
    case 'url':
      return collator.compare(a.url.replace(/^[a-z]+:\/\/(www\.)?/i, ''), b.url.replace(/^[a-z]+:\/\/(www\.)?/i, ''));
    case 'group':
      return byOrder(facts.groups.get(a.groupId) ?? NO_GROUP, facts.groups.get(b.groupId) ?? NO_GROUP) || byOrder(a, b);
    case 'visits':
      return a.visitCount - b.visitCount;
    case 'lastVisited':
      return (a.lastVisited ?? 0) - (b.lastVisited ?? 0);
    case 'createdAt':
      return a.createdAt - b.createdAt;
  }
}

export interface LibraryQuery {
  filter: LibraryFilter;
  text: string;
  sort: LibrarySort;
}

/** Gefilterte und sortierte Liste; bei Gleichstand entscheidet der Name. */
export function libraryList(lib: Library, query: LibraryQuery, facts: LibraryFacts): Favorite[] {
  const terms = query.text.toLowerCase().split(/\s+/).filter(Boolean);
  const sign = query.sort.descending ? -1 : 1;
  return lib.favorites
    .filter((f) => matchesFilter(f, query.filter, facts) && matchesText(f, terms, facts))
    .sort((a, b) => sign * compare(a, b, query.sort.key, facts) || collator.compare(favoriteName(a), favoriteName(b)));
}

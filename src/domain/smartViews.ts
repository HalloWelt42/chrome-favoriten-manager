/**
 * Automatische Gruppen: Ansichten über alle Favoriten, die sich aus den Daten ergeben
 * (Aufrufe, Zeitpunkte, Adresse). Sie speichern nichts und lassen sich nicht umsortieren.
 */
import type { Favorite, Library } from './types';
import { isPrivateHost } from './urls';

export const SMART_VIEWS = ['frequent', 'recent', 'home', 'inbox'] as const;
export type SmartView = (typeof SMART_VIEWS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Grenzen der automatischen Gruppen. */
export const SMART_RULES = {
  /** Häufig: ab so vielen Aufrufen. */
  frequentMinVisits: 3,
  /** Zuletzt: innerhalb so vieler Tage geöffnet. */
  recentDays: 30,
  /** Eingang: innerhalb so vieler Tage hinzugefügt und noch nie geöffnet. */
  inboxDays: 14
} as const;

const byVisits = (a: Favorite, b: Favorite): number =>
  b.visitCount - a.visitCount || (b.lastVisited ?? 0) - (a.lastVisited ?? 0);
const byLastVisited = (a: Favorite, b: Favorite): number => (b.lastVisited ?? 0) - (a.lastVisited ?? 0);
const byCreated = (a: Favorite, b: Favorite): number => b.createdAt - a.createdAt;
const byHost = (a: Favorite, b: Favorite): number => a.url.localeCompare(b.url, undefined, { numeric: true });

function matches(view: SmartView, fav: Favorite, now: number): boolean {
  if (fav.archivedAt !== null) return false;
  switch (view) {
    case 'frequent':
      return fav.visitCount >= SMART_RULES.frequentMinVisits;
    case 'recent':
      return fav.lastVisited !== null && now - fav.lastVisited <= SMART_RULES.recentDays * DAY_MS;
    case 'home':
      return /^https?:\/\//i.test(fav.url) && isPrivateHost(fav.url);
    case 'inbox':
      return fav.visitCount === 0 && now - fav.createdAt <= SMART_RULES.inboxDays * DAY_MS;
  }
}

const ORDER: Record<SmartView, (a: Favorite, b: Favorite) => number> = {
  frequent: byVisits,
  recent: byLastVisited,
  home: byHost,
  inbox: byCreated
};

/** Favoriten einer automatischen Gruppe in ihrer festen Reihenfolge. */
export function smartFavorites(lib: Library, view: SmartView, now = Date.now()): Favorite[] {
  return lib.favorites.filter((f) => matches(view, f, now)).sort(ORDER[view]);
}

/** Anzahl je automatischer Gruppe, in einem Durchlauf. */
export function smartCounts(lib: Library, now = Date.now()): Record<SmartView, number> {
  const counts: Record<SmartView, number> = { frequent: 0, recent: 0, home: 0, inbox: 0 };
  for (const fav of lib.favorites) {
    for (const view of SMART_VIEWS) if (matches(view, fav, now)) counts[view] += 1;
  }
  return counts;
}

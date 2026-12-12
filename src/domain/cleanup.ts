/**
 * Aufräumen: Vorschläge aus den Daten. Diese Funktionen finden nur; geändert wird über
 * library.ts, und erst nachdem der Nutzer die Vorschau bestätigt hat.
 */
import { favoritesOfGroup, isArchived } from './library';
import type { Favorite, Library } from './types';
import { isPrivateHost, originOfUrl } from './urls';
import { favoriteName, findDuplicates } from './views';

export const CLEANUP_RULES = {
  /** Ab dieser Länge gilt ein Name als Seitentitel, der sich kürzen lässt. */
  longNameMin: 40,
  /** Kürzer als so viele Zeichen wird ein Kurzname nicht. */
  shortNameMin: 3,
  /** Ab so vielen aktiven Favoriten schlägt Aufräumen vor, eine Gruppe aufzuteilen. */
  bigGroupMin: 300,
  /** So viele Favoriten einer Adresse braucht eine vorgeschlagene neue Gruppe. */
  splitDomainMin: 8
} as const;

const active = (lib: Library): Favorite[] => lib.favorites.filter((f) => !isArchived(f));

export function neverOpened(lib: Library): Favorite[] {
  return active(lib).filter((f) => f.visitCount === 0);
}

export function missingIcons(lib: Library): Favorite[] {
  return active(lib).filter((f) => f.icon.mode === 'auto' && f.icon.ref === null && /^https?:\/\//i.test(f.url));
}

// -- Lange Namen ---------------------------------------------------------------

/** Trenner in Seitentiteln: "Name | Rest", "Name - Rest", "Name: Rest", "Name · Rest". */
const TITLE_SEPARATOR = /\s+(?:[|·•»–—-]|::)\s+|:\s+/;

/** Kurzname aus einem Seitentitel; null, wenn sich nichts sinnvoll kürzen lässt. */
export function shortenName(name: string): string | null {
  const first = name.split(TITLE_SEPARATOR)[0]?.trim() ?? '';
  if (first.length < CLEANUP_RULES.shortNameMin || first.length >= name.trim().length) return null;
  return first;
}

export interface NameChange {
  favorite: Favorite;
  name: string;
}

export function longNames(lib: Library): NameChange[] {
  const out: NameChange[] = [];
  for (const favorite of active(lib)) {
    const current = favoriteName(favorite);
    if (current.length < CLEANUP_RULES.longNameMin) continue;
    const name = shortenName(current);
    if (name) out.push({ favorite, name });
  }
  return out;
}

// -- Adressen umziehen ----------------------------------------------------------

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export interface OriginUse {
  origin: string;
  favorites: Favorite[];
}

/** Ursprünge mit nackter privater IP-Adresse (Heimnetz), die meistgenutzten zuerst. */
export function ipOrigins(lib: Library): OriginUse[] {
  const byOrigin = new Map<string, Favorite[]>();
  for (const fav of lib.favorites) {
    const origin = originOfUrl(fav.url);
    if (!origin || !IPV4.test(new URL(origin).hostname) || !isPrivateHost(origin)) continue;
    byOrigin.set(origin, [...(byOrigin.get(origin) ?? []), fav]);
  }
  return [...byOrigin]
    .map(([origin, favorites]) => ({ origin, favorites }))
    .sort((a, b) => b.favorites.length - a.favorites.length || a.origin.localeCompare(b.origin, undefined, { numeric: true }));
}

/**
 * Prüft eine neue Adresse für einen Umzug. Ohne Protokoll gilt https. Liefert den Ursprung
 * (ohne Pfad) oder null, wenn die Eingabe keiner ist.
 */
export function parseOrigin(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname || (u.pathname !== '/' && u.pathname !== '') || u.search || u.hash) return null;
    return u.origin;
  } catch {
    return null;
  }
}

// -- Große Gruppe aufteilen -----------------------------------------------------------

/** Host ohne www als Name für eine vorgeschlagene Gruppe. */
export function siteOf(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return host || null;
  } catch {
    return null;
  }
}

export interface SplitSuggestion {
  site: string;
  favorites: Favorite[];
}

/** Die größte Gruppe, wenn sie die Grenze überschreitet. */
export function bigGroup(lib: Library): { groupId: string; count: number } | null {
  let best: { groupId: string; count: number } | null = null;
  for (const group of lib.groups) {
    const count = favoritesOfGroup(lib, group.id).length;
    if (count >= CLEANUP_RULES.bigGroupMin && (!best || count > best.count)) best = { groupId: group.id, count };
  }
  return best;
}

/** Häufige Seiten einer Gruppe, aus denen eigene Gruppen werden könnten. */
export function splitSuggestions(lib: Library, groupId: string): SplitSuggestion[] {
  const bySite = new Map<string, Favorite[]>();
  for (const fav of favoritesOfGroup(lib, groupId)) {
    const site = siteOf(fav.url);
    if (site) bySite.set(site, [...(bySite.get(site) ?? []), fav]);
  }
  return [...bySite]
    .filter(([, favs]) => favs.length >= CLEANUP_RULES.splitDomainMin)
    .map(([site, favorites]) => ({ site, favorites }))
    .sort((a, b) => b.favorites.length - a.favorites.length || a.site.localeCompare(b.site));
}

// -- Übersicht ----------------------------------------------------------------------

export interface CleanupSummary {
  /** Überzählige Einträge doppelter Adressen. */
  duplicates: number;
  never: number;
  icons: number;
  ipFavorites: number;
  longNames: number;
  split: { groupId: string; count: number; suggestions: SplitSuggestion[] } | null;
  /** Wie viele Vorschläge etwas zu tun haben. */
  open: number;
}

/** canSearchIcons: false, wo keine Icon-Suche möglich ist (Webseite); dann entfällt der Vorschlag. */
export function cleanupSummary(lib: Library, canSearchIcons = true): CleanupSummary {
  const duplicates = findDuplicates(lib).reduce((n, set) => n + set.favorites.length - 1, 0);
  const never = neverOpened(lib).length;
  const icons = canSearchIcons ? missingIcons(lib).length : 0;
  const ipFavorites = ipOrigins(lib).reduce((n, o) => n + o.favorites.length, 0);
  const long = longNames(lib).length;
  const big = bigGroup(lib);
  const suggestions = big ? splitSuggestions(lib, big.groupId) : [];
  const split = big && suggestions.length > 0 ? { ...big, suggestions } : null;
  const open = [duplicates, never, icons, ipFavorites, long, split ? 1 : 0].filter((n) => n > 0).length;
  return { duplicates, never, icons, ipFavorites, longNames: long, split, open };
}

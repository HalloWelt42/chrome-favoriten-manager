/**
 * Was ein Abgleich entfernt (auf einem anderen Gerät endgültig gelöscht), verschwindet hier
 * nicht, sondern bleibt im Papierkorb dieses Geräts. Die Einträge sind nur hier und gehen nie
 * hinaus (records.ts); zurückgeholt gelten sie wieder überall.
 */
import type { Favorite, Group, Library, TrashEntry } from '../domain/types';

interface Known {
  favorites: Map<string, { favorite: Favorite; deletedAt: number | null }>;
  groups: Map<string, { group: Group; deletedAt: number | null }>;
}

/** Alle Favoriten und Gruppen einer Bibliothek, aktiv oder im Papierkorb. */
function known(lib: Library): Known {
  const favorites: Known['favorites'] = new Map();
  const groups: Known['groups'] = new Map();
  for (const f of lib.favorites) favorites.set(f.id, { favorite: f, deletedAt: null });
  for (const g of lib.groups) groups.set(g.id, { group: g, deletedAt: null });
  for (const e of lib.trash) {
    if (e.kind === 'favorite') favorites.set(e.id, { favorite: e.favorite, deletedAt: e.deletedAt });
    else {
      groups.set(e.id, { group: e.group, deletedAt: e.deletedAt });
      for (const f of e.favorites) favorites.set(f.id, { favorite: f, deletedAt: e.deletedAt });
    }
  }
  return { favorites, groups };
}

/** Legt, was zwischen before und after verschwunden ist, in den Papierkorb dieses Geräts. */
export function keepRemovedInTrash(before: Library, after: Library, now: number): Library {
  const old = known(before);
  const still = known(after);
  const entries: TrashEntry[] = [];
  const covered = new Set<string>();

  for (const [id, { group, deletedAt }] of old.groups) {
    if (still.groups.has(id)) continue;
    const favorites = [...old.favorites.values()]
      .map((v) => v.favorite)
      .filter((f) => f.groupId === id && !still.favorites.has(f.id));
    favorites.forEach((f) => covered.add(f.id));
    entries.push({ id, kind: 'group', deletedAt: deletedAt ?? now, group: { ...group, isDefault: false }, favorites, removedBySync: true });
  }
  for (const [id, { favorite, deletedAt }] of old.favorites) {
    if (still.favorites.has(id) || covered.has(id)) continue;
    entries.push({ id, kind: 'favorite', deletedAt: deletedAt ?? now, favorite, removedBySync: true });
  }
  if (entries.length === 0) return after;
  return { ...after, trash: [...entries, ...after.trash].sort((a, b) => b.deletedAt - a.deletedAt) };
}

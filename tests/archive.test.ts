import { describe, expect, it } from 'vitest';
import { normalizeLibrary } from '../src/data/normalize';
import {
  addFavorite,
  archiveFavorites,
  countByGroup,
  favoritesOfGroup,
  groupMembers,
  moveFavoriteWithinGroup,
  restoreFromTrash,
  trashFavorites,
  unarchiveFavorites
} from '../src/domain/library';
import { searchFavorites } from '../src/domain/views';
import type { Library } from '../src/domain/types';

function library(names: string[]): Library {
  const lib = normalizeLibrary({}, 'Favoriten', 1);
  for (const name of names) addFavorite(lib, { url: `https://${name}.de/`, alias: name }, 1);
  return lib;
}

const id = (lib: Library, name: string): string => lib.favorites.find((f) => f.alias === name)!.id;
const groupId = (lib: Library): string => lib.groups[0]!.id;
const active = (lib: Library): string[] => favoritesOfGroup(lib, groupId(lib)).map((f) => f.alias);
const all = (lib: Library): string[] => groupMembers(lib, groupId(lib)).map((f) => f.alias);

describe('Archiv', () => {
  it('nimmt aus dem Raster, lässt in Gruppe und Suche', () => {
    const lib = library(['a', 'b', 'c']);
    expect(archiveFavorites(lib, [id(lib, 'b')], 5)).toBe(1);
    expect(active(lib)).toEqual(['a', 'c']);
    expect(all(lib)).toEqual(['a', 'c', 'b']);
    expect(countByGroup(lib).get(groupId(lib))).toBe(2);
    expect(searchFavorites(lib, 'b').map((h) => h.favorite.alias)).toContain('b');
  });

  it('Positionen beim Umsortieren zählen nur die aktiven', () => {
    const lib = library(['a', 'b', 'c', 'd']);
    archiveFavorites(lib, [id(lib, 'a')], 5);
    moveFavoriteWithinGroup(lib, id(lib, 'd'), 0, 6);
    expect(active(lib)).toEqual(['d', 'b', 'c']);
    expect(all(lib)).toEqual(['d', 'b', 'c', 'a']);
  });

  it('neue Favoriten landen vor den archivierten', () => {
    const lib = library(['a', 'b']);
    archiveFavorites(lib, [id(lib, 'a')], 5);
    addFavorite(lib, { url: 'https://n.de/', alias: 'n' }, 6);
    expect(active(lib)).toEqual(['b', 'n']);
    expect(all(lib)).toEqual(['b', 'n', 'a']);
  });

  it('Zurückholen stellt ans Ende der aktiven', () => {
    const lib = library(['a', 'b', 'c']);
    archiveFavorites(lib, [id(lib, 'a')], 5);
    expect(unarchiveFavorites(lib, [id(lib, 'a')], 6)).toBe(1);
    expect(active(lib)).toEqual(['b', 'c', 'a']);
    expect(lib.favorites.find((f) => f.alias === 'a')!.archivedAt).toBeNull();
  });

  it('archivierte Favoriten kommen archiviert aus dem Papierkorb zurück', () => {
    const lib = library(['a', 'b']);
    archiveFavorites(lib, [id(lib, 'a')], 5);
    const [entry] = trashFavorites(lib, [id(lib, 'a')], 6);
    restoreFromTrash(lib, [entry!.id], 7);
    expect(active(lib)).toEqual(['b']);
    expect(all(lib)).toEqual(['b', 'a']);
  });

  it('ältere Daten ohne Feld gelten als aktiv', () => {
    const lib = normalizeLibrary({ favorites: [{ url: 'https://x.de/', groupId: 'g' }], groups: [{ id: 'g', name: 'G' }] }, 'Favoriten', 1);
    expect(lib.favorites[0]!.archivedAt).toBeNull();
  });
});

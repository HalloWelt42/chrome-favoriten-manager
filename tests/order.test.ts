import { describe, expect, it } from 'vitest';
import { normalizeLibrary } from '../src/data/normalize';
import { addFavorite, addGroup, favoritesOfGroup, moveFavoriteWithinGroup, moveGroup, restoreFromTrash, sortedGroups, trashFavorites } from '../src/domain/library';
import { byOrder, placeAt } from '../src/domain/order';
import type { Library } from '../src/domain/types';

function library(count: number): Library {
  const lib = normalizeLibrary({}, 'Favoriten', 1);
  for (let i = 0; i < count; i++) addFavorite(lib, { url: `https://s${i}.de/` }, 1);
  return lib;
}

const urls = (lib: Library): string[] => favoritesOfGroup(lib, lib.groups[0]!.id).map((f) => f.url);

describe('Bruchindex', () => {
  it('Verschieben ändert nur den Schlüssel des bewegten Favoriten', () => {
    const lib = library(5);
    const before = new Map(lib.favorites.map((f) => [f.id, f.order]));
    const moving = favoritesOfGroup(lib, lib.groups[0]!.id)[4]!;
    moveFavoriteWithinGroup(lib, moving.id, 1, 2);
    expect(urls(lib)).toEqual(['https://s0.de/', 'https://s4.de/', 'https://s1.de/', 'https://s2.de/', 'https://s3.de/']);
    const changed = lib.favorites.filter((f) => before.get(f.id) !== f.order).map((f) => f.id);
    expect(changed).toEqual([moving.id]);
  });

  it('gleiche Schlüssel entscheidet die Kennung, Einfügen dazwischen verschlüsselt neu', () => {
    const items = [{ id: 'b', order: 'a1' }, { id: 'a', order: 'a1' }, { id: 'c', order: 'a2' }];
    expect([...items].sort(byOrder).map((i) => i.id)).toEqual(['a', 'b', 'c']);
    const sorted = [...items].sort(byOrder);
    const moving = { id: 'x', order: '' };
    placeAt(sorted, [moving], 1);
    expect([...sorted, moving].sort(byOrder).map((i) => i.id)).toEqual(['a', 'x', 'b', 'c']);
  });

  it('Gruppen umsortieren und neue Gruppen kommen ans Ende', () => {
    const lib = library(0);
    const two = addGroup(lib, { name: 'Zwei', icon: '📁', color: '#000000' }, 1);
    const three = addGroup(lib, { name: 'Drei', icon: '📁', color: '#000000' }, 1);
    expect(sortedGroups(lib).map((g) => g.name)).toEqual(['Favoriten', 'Zwei', 'Drei']);
    moveGroup(lib, three.id, 0);
    expect(sortedGroups(lib).map((g) => g.id)).toEqual([three.id, lib.groups[0]!.id, two.id]);
  });

  it('wiederhergestellte Favoriten kommen an ihre alte Stelle', () => {
    const lib = library(4);
    const target = favoritesOfGroup(lib, lib.groups[0]!.id)[2]!;
    const entries = trashFavorites(lib, [target.id], 2);
    expect(entries[0]!.id).toBe(target.id);
    addFavorite(lib, { url: 'https://neu.de/' }, 3, 0);
    restoreFromTrash(lib, [target.id], 4);
    expect(urls(lib)).toEqual(['https://neu.de/', 'https://s0.de/', 'https://s1.de/', 'https://s2.de/', 'https://s3.de/']);
  });
});

describe('Übernahme aus Schema 4', () => {
  it('macht aus Positionen Schlüssel und aus Papierkorb-Kennungen die der Datensätze', () => {
    const fav = (id: string, position: number, groupId = 'g') => ({ id, url: `https://${id}.de/`, groupId, position });
    const lib = normalizeLibrary(
      {
        schemaVersion: 4,
        groups: [
          { id: 'h', name: 'Zwei', position: 1 },
          { id: 'g', name: 'Eins', position: 0, isDefault: true }
        ],
        favorites: [fav('c', 2), fav('a', 0), fav('b', 1), fav('x', 0, 'h')],
        trash: [
          { id: 'eintrag-1', kind: 'favorite', deletedAt: 5, favorite: fav('t', 1) },
          { id: 'eintrag-2', kind: 'group', deletedAt: 6, group: { id: 'k', name: 'Weg', position: 2 }, favorites: [fav('u', 1, 'k'), fav('v', 0, 'k')] }
        ]
      },
      'Favoriten',
      1
    );
    expect(sortedGroups(lib).map((g) => g.id)).toEqual(['g', 'h']);
    expect(favoritesOfGroup(lib, 'g').map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(lib.trash.map((e) => e.id)).toEqual(['t', 'k']);
    const group = lib.trash[1]!;
    expect(group.kind === 'group' && [...group.favorites].sort(byOrder).map((f) => f.id)).toEqual(['v', 'u']);
    // t hatte Position 1 wie heute b; gleicher Schlüssel, die Kennung entscheidet: direkt neben b.
    restoreFromTrash(lib, ['t'], 7);
    expect(favoritesOfGroup(lib, 'g').map((f) => f.id)).toEqual(['a', 'b', 't', 'c']);
  });
});

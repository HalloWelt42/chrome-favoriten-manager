import { describe, expect, it } from 'vitest';
import { normalizeLibrary } from '../src/data/normalize';
import { addFavorite, archiveFavorites } from '../src/domain/library';
import { filterCounts, libraryFacts, libraryList } from '../src/domain/libraryList';
import type { Library } from '../src/domain/types';

function library(): Library {
  const lib = normalizeLibrary({}, 'Favoriten', 1);
  addFavorite(lib, { url: 'https://zeit.de/', alias: 'Zeit' }, 1);
  addFavorite(lib, { url: 'https://www.zeit.de', alias: 'Zeit doppelt' }, 2);
  addFavorite(lib, { url: 'http://alt.example.org/', alias: 'Alt' }, 3);
  addFavorite(lib, { url: 'http://nas:5000/', alias: 'NAS' }, 4);
  addFavorite(lib, { url: 'https://archiv.de/', alias: 'Archiviert' }, 5);
  archiveFavorites(lib, [lib.favorites.find((f) => f.alias === 'Archiviert')!.id], 6);
  lib.favorites.find((f) => f.alias === 'NAS')!.visitCount = 7;
  return lib;
}

const names = (lib: Library, filter: Parameters<typeof libraryList>[1]['filter'], text = ''): string[] =>
  libraryList(lib, { filter, text, sort: { key: 'name', descending: false } }, libraryFacts(lib)).map((f) => f.alias);

describe('Bibliothek', () => {
  it('Alle zeigt auch archivierte, andere Filter nur aktive', () => {
    const lib = library();
    expect(names(lib, 'all')).toEqual(['Alt', 'Archiviert', 'NAS', 'Zeit', 'Zeit doppelt']);
    expect(names(lib, 'never')).toEqual(['Alt', 'Zeit', 'Zeit doppelt']);
    expect(names(lib, 'archived')).toEqual(['Archiviert']);
  });

  it('Doppelte, Heimnetz und http ohne Heimnetz', () => {
    const lib = library();
    expect(names(lib, 'duplicate')).toEqual(['Zeit', 'Zeit doppelt']);
    expect(names(lib, 'home')).toEqual(['NAS']);
    expect(names(lib, 'http')).toEqual(['Alt']);
  });

  it('Text sucht in Name, Adresse und Gruppe', () => {
    const lib = library();
    expect(names(lib, 'all', 'zeit')).toEqual(['Zeit', 'Zeit doppelt']);
    expect(names(lib, 'all', 'favoriten nas')).toEqual(['NAS']);
  });

  it('Sortierung nach Aufrufen absteigend', () => {
    const lib = library();
    const list = libraryList(lib, { filter: 'all', text: '', sort: { key: 'visits', descending: true } }, libraryFacts(lib));
    expect(list[0]!.alias).toBe('NAS');
  });

  it('Zähler passen zu den Filtern', () => {
    const lib = library();
    expect(filterCounts(lib, libraryFacts(lib))).toEqual({ all: 5, home: 1, never: 3, duplicate: 2, noIcon: 4, http: 1, archived: 1 });
  });
});

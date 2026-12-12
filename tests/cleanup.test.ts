import { describe, expect, it } from 'vitest';
import { normalizeLibrary } from '../src/data/normalize';
import { cleanupSummary, ipOrigins, longNames, parseOrigin, shortenName, splitSuggestions } from '../src/domain/cleanup';
import { addFavorite, addGroup, favoritesOfGroup, moveOrigins, renameFavorites, splitIntoGroups } from '../src/domain/library';
import type { Library } from '../src/domain/types';
import { rewriteOrigin } from '../src/domain/urls';

function library(urls: [string, string?][]): Library {
  const lib = normalizeLibrary({}, 'Favoriten', 1);
  for (const [url, alias] of urls) addFavorite(lib, { url, alias }, 1);
  return lib;
}

describe('Kurznamen', () => {
  it('nimmt den Anfang eines Seitentitels', () => {
    expect(shortenName('DIE ZEIT | Nachrichten, News, Hintergründe und Debatten')).toBe('DIE ZEIT');
    expect(shortenName('Paperless-ngx - Dokumente verwalten')).toBe('Paperless-ngx');
    expect(shortenName('Kolleg Wiki: Startseite')).toBe('Kolleg Wiki');
  });

  it('lässt Namen ohne Trenner, Adressen und zu kurze Anfänge', () => {
    expect(shortenName('Ein langer Name ohne jeden Trenner im Titel')).toBeNull();
    expect(shortenName('192.168.178.49:8420')).toBeNull();
    expect(shortenName('Re: [PHP-DEV] Re: EBNF')).toBeNull();
  });

  it('schlägt nur lange Namen vor und setzt sie auf Wunsch', () => {
    const lib = library([['https://zeit.de/', 'DIE ZEIT | Nachrichten, News, Hintergründe und Debatten'], ['https://a.de/', 'Kurz | Rest']]);
    const changes = longNames(lib);
    expect(changes.map((c) => c.name)).toEqual(['DIE ZEIT']);
    expect(renameFavorites(lib, changes.map((c) => ({ id: c.favorite.id, alias: c.name })), 2)).toBe(1);
    expect(lib.favorites[0]!.alias).toBe('DIE ZEIT');
  });
});

describe('Adressen umziehen', () => {
  it('findet nackte IP-Ursprünge, meistgenutzte zuerst', () => {
    const lib = library([['http://192.168.178.49:8420/board/HELF'], ['http://192.168.178.49:8420/'], ['http://192.168.178.1/'], ['https://pinnwand.pi5.lan/']]);
    expect(ipOrigins(lib).map((o) => [o.origin, o.favorites.length])).toEqual([
      ['http://192.168.178.49:8420', 2],
      ['http://192.168.178.1', 1]
    ]);
  });

  it('prüft die neue Adresse: ohne Protokoll https, kein Pfad', () => {
    expect(parseOrigin('pinnwand.pi5.lan')).toBe('https://pinnwand.pi5.lan');
    expect(parseOrigin('http://nas.lan:5000')).toBe('http://nas.lan:5000');
    expect(parseOrigin('https://nas.lan/pfad')).toBeNull();
    expect(parseOrigin('')).toBeNull();
  });

  it('zieht um und behält Pfad, Suche und Anker', () => {
    expect(rewriteOrigin('http://192.168.178.49:8420/board/HELF?x=1#k', 'http://192.168.178.49:8420', 'https://pinnwand.pi5.lan')).toBe(
      'https://pinnwand.pi5.lan/board/HELF?x=1#k'
    );
    const lib = library([['http://192.168.178.49:8420/board', 'Pinnwand'], ['http://192.168.178.1/']]);
    expect(moveOrigins(lib, [{ from: 'http://192.168.178.49:8420', to: 'https://pinnwand.pi5.lan' }], 2)).toBe(1);
    expect(lib.favorites.map((f) => f.url)).toEqual(['https://pinnwand.pi5.lan/board', 'http://192.168.178.1/']);
    expect(lib.favorites[0]!.alias).toBe('Pinnwand');
  });
});

describe('Große Gruppe aufteilen', () => {
  it('schlägt häufige Seiten vor und verschiebt in neue Gruppen', () => {
    const urls: [string][] = [
      ...Array.from({ length: 9 }, (_, i): [string] => [`https://github.com/p${i}`]),
      ...Array.from({ length: 3 }, (_, i): [string] => [`https://wiki.de/${i}`])
    ];
    const lib = library(urls);
    const groupId = lib.groups[0]!.id;
    const suggestions = splitSuggestions(lib, groupId);
    expect(suggestions.map((s) => [s.site, s.favorites.length])).toEqual([['github.com', 9]]);
    const moved = splitIntoGroups(lib, [{ name: 'GitHub', icon: '📁', color: '#000000', ids: suggestions[0]!.favorites.map((f) => f.id) }], 2);
    expect(moved).toBe(9);
    const created = lib.groups.find((g) => g.name === 'GitHub')!;
    expect(favoritesOfGroup(lib, created.id)).toHaveLength(9);
    expect(favoritesOfGroup(lib, groupId)).toHaveLength(3);
  });
});

describe('Übersicht', () => {
  it('zählt offene Vorschläge', () => {
    const lib = library([['https://a.de/'], ['https://www.a.de'], ['http://10.0.0.2/']]);
    addGroup(lib, { name: 'Leer', icon: '📁', color: '#000000' }, 1);
    const s = cleanupSummary(lib);
    expect(s.duplicates).toBe(1);
    expect(s.never).toBe(3);
    expect(s.ipFavorites).toBe(1);
    expect(s.split).toBeNull();
    expect(s.open).toBe(4);
  });
});

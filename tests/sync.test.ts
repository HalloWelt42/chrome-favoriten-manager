import { describe, expect, it } from 'vitest';
import { normalizeLibrary } from '../src/data/normalize';
import {
  addFavorite,
  addGroup,
  favoritesOfGroup,
  moveFavorites,
  moveFavoriteWithinGroup,
  purgeTrash,
  recordVisit,
  restoreFromTrash,
  trashFavorites,
  trashGroup,
  updateFavorite
} from '../src/domain/library';
import type { Library } from '../src/domain/types';
import { formatHlc, parseHlc, receive, tick } from '../src/sync/hlc';
import { applyChanges, collectChanges } from '../src/sync/merge';
import { fromRecords, toRecords } from '../src/sync/records';
import { createSyncState, trackChanges, type SyncState } from '../src/sync/state';

interface Device {
  lib: Library;
  state: SyncState;
}

const normalize = (lib: unknown): Library => normalizeLibrary(lib, 'Favoriten', 1);

function device(node: string, lib: Library): Device {
  return { lib: structuredClone(lib), state: createSyncState(node) };
}

/** Lokale Änderung wie in der Datenschicht: ändern, prüfen, Änderungen stempeln. */
function edit(dev: Device, now: number, fn: (lib: Library) => void): void {
  const before = dev.lib;
  const draft = structuredClone(before);
  fn(draft);
  dev.lib = normalize(draft);
  dev.state = trackChanges(dev.state, before, dev.lib, now);
}

function send(from: Device, to: Device): number {
  const result = applyChanges(to.lib, to.state, collectChanges(from.state, from.lib, null));
  to.lib = normalize(result.library);
  to.state = result.state;
  return result.applied;
}

/** Was beide Geräte gemeinsam haben müssen (ohne Gerätedinge). */
function shared(dev: Device): unknown {
  const records = [...toRecords(dev.lib).entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  return { records: records.map(([key, r]) => [key, r.fields]), visits: dev.lib.favorites.map((f) => [f.id, f.visitCount]).sort() };
}

function base(urls: string[]): Library {
  const lib = normalize({});
  for (const url of urls) addFavorite(lib, { url }, 100);
  return lib;
}

const names = (lib: Library, groupId = lib.groups[0]!.id): string[] => favoritesOfGroup(lib, groupId).map((f) => f.alias || f.url);

describe('Uhr', () => {
  it('ordnet Stempel nach Zeit, Zähler und Gerät, auch bei gleicher Uhrzeit', () => {
    const a = tick({ ms: 0, counter: 0 }, 1000, 'a');
    const b = tick(a.clock, 1000, 'a');
    expect(b.stamp > a.stamp).toBe(true);
    expect(parseHlc(b.stamp)).toEqual({ ms: 1000, counter: 1, node: 'a' });
    // Nach einem fremden, späteren Stempel stempelt dieses Gerät später, auch wenn seine Uhr nachgeht.
    const clock = receive({ ms: 1000, counter: 0 }, formatHlc(5000, 3, 'b'));
    expect(tick(clock, 1200, 'a').stamp > formatHlc(5000, 3, 'b')).toBe(true);
  });
});

describe('Datensätze', () => {
  it('bilden die Bibliothek samt Papierkorb und Archiv verlustfrei ab', () => {
    const lib = base(['https://a.de/', 'https://b.de/', 'https://c.de/']);
    const group = addGroup(lib, { name: 'Zwei', icon: '🏠', color: '#ff0000' }, 100);
    addFavorite(lib, { url: 'https://g.de/', groupId: group.id }, 100);
    lib.favorites[0]!.archivedAt = 150;
    trashFavorites(lib, [lib.favorites[1]!.id], 200);
    trashGroup(lib, group.id, 300);
    const back = normalize(fromRecords(toRecords(lib).values(), lib, (id) => lib.favorites.find((f) => f.id === id)?.visitCount ?? 0));
    expect(back).toEqual(normalize(lib));
  });
});

describe('Änderungen erkennen', () => {
  it('stempelt nur geänderte Felder und behält die Herkunft der übrigen', () => {
    const dev = device('a', base(['https://a.de/', 'https://b.de/']));
    const [first, second] = dev.lib.favorites;
    edit(dev, 500, (lib) => updateFavorite(lib, first!.id, { alias: 'Neu' }, 500));
    const stamps = dev.state.stamps[`favorite:${first!.id}`]!;
    expect(parseHlc(stamps.alias!)?.ms).toBe(500);
    expect(parseHlc(stamps.url!)?.ms).toBe(100);
    expect(dev.state.stamps[`favorite:${second!.id}`]).toBeUndefined();
  });

  it('hinterlässt nach endgültigem Löschen einen Grabstein', () => {
    const dev = device('a', base(['https://a.de/']));
    const id = dev.lib.favorites[0]!.id;
    edit(dev, 500, (lib) => trashFavorites(lib, [id], 500));
    expect(dev.state.tombstones[`favorite:${id}`]).toBeUndefined();
    edit(dev, 600, (lib) => purgeTrash(lib, 'all'));
    expect(parseHlc(dev.state.tombstones[`favorite:${id}`]!)?.ms).toBe(600);
  });
});

describe('Zusammenführen', () => {
  it('neues Gerät bekommt alles', () => {
    const a = device('a', base(['https://a.de/', 'https://b.de/']));
    edit(a, 200, (lib) => updateFavorite(lib, lib.favorites[0]!.id, { alias: 'Eins' }, 200));
    const b = device('b', normalize({}));
    send(a, b);
    expect(names(b.lib)).toEqual(['Eins', 'https://b.de/']);
  });

  it('Name auf einem und Gruppe auf dem anderen Gerät: beides bleibt', () => {
    const start = base(['https://a.de/', 'https://b.de/']);
    const group = addGroup(start, { name: 'Zwei', icon: '🏠', color: '#ff0000' }, 100);
    const a = device('a', start);
    const b = device('b', start);
    const id = start.favorites[0]!.id;
    edit(a, 200, (lib) => updateFavorite(lib, id, { alias: 'Umbenannt' }, 200));
    edit(b, 300, (lib) => moveFavorites(lib, [id], group.id, 300));
    send(a, b);
    send(b, a);
    for (const dev of [a, b]) expect(names(dev.lib, group.id)).toEqual(['Umbenannt']);
    expect(shared(a)).toEqual(shared(b));
  });

  it('dasselbe Feld auf zwei Geräten: die jüngere Änderung gewinnt', () => {
    const start = base(['https://a.de/']);
    const a = device('a', start);
    const b = device('b', start);
    const id = start.favorites[0]!.id;
    edit(a, 300, (lib) => updateFavorite(lib, id, { alias: 'Später' }, 300));
    edit(b, 200, (lib) => updateFavorite(lib, id, { alias: 'Früher' }, 200));
    send(a, b);
    send(b, a);
    expect(a.lib.favorites[0]!.alias).toBe('Später');
    expect(b.lib.favorites[0]!.alias).toBe('Später');
  });

  it('gleichzeitiges Umsortieren ergibt auf beiden Geräten dieselbe Reihenfolge', () => {
    const start = base(['https://a/', 'https://b/', 'https://c/', 'https://d/']);
    const a = device('a', start);
    const b = device('b', start);
    const [, , c, d] = favoritesOfGroup(start, start.groups[0]!.id);
    edit(a, 200, (lib) => moveFavoriteWithinGroup(lib, d!.id, 0, 200));
    edit(b, 210, (lib) => moveFavoriteWithinGroup(lib, c!.id, 1, 210));
    send(a, b);
    send(b, a);
    expect(names(a.lib)).toEqual(names(b.lib));
    expect(names(a.lib)).toEqual(['https://d/', 'https://a/', 'https://c/', 'https://b/']);
  });

  it('endgültig gelöscht verschwindet überall, eine spätere Änderung holt zurück', () => {
    const start = base(['https://a.de/', 'https://b.de/']);
    const a = device('a', start);
    const b = device('b', start);
    const id = start.favorites[0]!.id;
    edit(a, 200, (lib) => trashFavorites(lib, [id], 200));
    edit(a, 210, (lib) => purgeTrash(lib, 'all'));
    send(a, b);
    expect(b.lib.favorites.map((f) => f.id)).not.toContain(id);

    const c = device('c', start);
    edit(c, 300, (lib) => updateFavorite(lib, id, { alias: 'Noch gebraucht' }, 300));
    send(a, c);
    expect(c.lib.favorites.find((f) => f.id === id)?.alias).toBe('Noch gebraucht');
    send(c, a);
    expect(a.lib.favorites.find((f) => f.id === id)?.alias).toBe('Noch gebraucht');
  });

  it('Gruppe im Papierkorb wandert mit ihren Favoriten, Wiederherstellen ebenso', () => {
    const start = base([]);
    const group = addGroup(start, { name: 'Zwei', icon: '🏠', color: '#ff0000' }, 100);
    addFavorite(start, { url: 'https://g1.de/', groupId: group.id }, 100);
    addFavorite(start, { url: 'https://g2.de/', groupId: group.id }, 100);
    const a = device('a', start);
    const b = device('b', start);
    edit(a, 200, (lib) => trashGroup(lib, group.id, 200));
    send(a, b);
    expect(b.lib.groups.map((g) => g.id)).not.toContain(group.id);
    const entry = b.lib.trash.find((e) => e.id === group.id);
    expect(entry?.kind === 'group' && entry.favorites.map((f) => f.url).sort()).toEqual(['https://g1.de/', 'https://g2.de/']);
    edit(b, 300, (lib) => restoreFromTrash(lib, [group.id], 300));
    send(b, a);
    expect(names(a.lib, group.id)).toEqual(['https://g1.de/', 'https://g2.de/']);
    expect(shared(a)).toEqual(shared(b));
  });

  it('Besuche zählen je Gerät, der Altbestand nur einmal', () => {
    const start = base(['https://a.de/']);
    start.favorites[0]!.visitCount = 5;
    const a = device('a', start);
    const b = device('b', start);
    const id = start.favorites[0]!.id;
    edit(a, 200, (lib) => {
      recordVisit(lib, id, 200);
      recordVisit(lib, id, 201);
    });
    edit(b, 300, (lib) => {
      for (let i = 0; i < 3; i++) recordVisit(lib, id, 300 + i);
    });
    send(a, b);
    send(b, a);
    expect(a.lib.favorites[0]!.visitCount).toBe(10);
    expect(b.lib.favorites[0]!.visitCount).toBe(10);
    // Wiederholtes Senden zählt nichts doppelt.
    expect(send(a, b)).toBe(0);
    expect(b.lib.favorites[0]!.visitCount).toBe(10);
  });

  it('Gerätedinge wie die Schriftgröße bleiben je Gerät', () => {
    const start = base([]);
    const a = device('a', start);
    const b = device('b', start);
    edit(a, 200, (lib) => {
      lib.settings.uiScale = 'xlarge';
      lib.settings.grid.columns = 9;
    });
    send(a, b);
    expect(b.lib.settings.uiScale).toBe('normal');
    expect(b.lib.settings.grid.columns).toBe(9);
  });

  it('nach dem Abgleich ist ein zweiter ohne Wirkung', () => {
    const start = base(['https://a.de/', 'https://b.de/']);
    const a = device('a', start);
    const b = device('b', normalize({}));
    edit(a, 200, (lib) => updateFavorite(lib, lib.favorites[1]!.id, { alias: 'Zwei' }, 200));
    send(a, b);
    send(b, a);
    expect(send(a, b)).toBe(0);
    expect(send(b, a)).toBe(0);
    expect(shared(a)).toEqual(shared(b));
  });
});

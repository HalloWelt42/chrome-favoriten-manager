import { describe, expect, it } from 'vitest';
import type { Favorite } from '../src/domain/types';
import { arrange } from '../src/newtab/arrange';
import { paginate } from '../src/domain/views';

const favs = (n: number): Favorite[] => Array.from({ length: n }, (_, i) => ({ id: `f${i}` }) as Favorite);
const ids = (entries: ReturnType<typeof arrange>): string[] => entries.map((e) => (e.kind === 'slot' ? '_' : e.favorite.id));

describe('Anordnung beim Ziehen', () => {
  it('ohne Ziehen bleibt alles, wie es ist', () => {
    expect(ids(arrange(favs(3), null, 0))).toEqual(['f0', 'f1', 'f2']);
  });

  it('die Lücke steht an der Einfügestelle, der gezogene Favorit fehlt', () => {
    expect(ids(arrange(favs(4), 'f1', 1))).toEqual(['f0', '_', 'f2', 'f3']);
    expect(ids(arrange(favs(4), 'f1', 3))).toEqual(['f0', 'f2', 'f3', '_']);
    expect(ids(arrange(favs(4), 'f3', 0))).toEqual(['_', 'f0', 'f1', 'f2']);
  });

  it('die Länge bleibt gleich, damit die Seitenzahl beim Ziehen steht', () => {
    const list = favs(10);
    const entries = arrange(list, 'f8', 1);
    expect(entries).toHaveLength(10);
    expect(paginate(entries, 0, 4, true).pageCount).toBe(paginate(list, 0, 4, true).pageCount);
  });

  it('über Seitengrenzen: von Seite 3 an den Anfang von Seite 1', () => {
    const entries = arrange(favs(10), 'f7', 0);
    expect(ids(paginate(entries, 0, 4, true).items)).toEqual(['_', 'f0', 'f1']);
    expect(ids(paginate(entries, 2, 4, true).items)).toEqual(['f5', 'f6', 'f8']);
  });

  it('Einfügestellen außerhalb werden begrenzt', () => {
    expect(ids(arrange(favs(3), 'f0', 99))).toEqual(['f1', 'f2', '_']);
    expect(ids(arrange(favs(3), 'f2', -5))).toEqual(['_', 'f0', 'f1']);
  });
});

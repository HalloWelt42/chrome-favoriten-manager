import { describe, expect, it } from 'vitest';
import { smartCounts, smartFavorites, SMART_RULES } from '../src/domain/smartViews';
import type { Favorite, Library } from '../src/domain/types';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 12);

function fav(id: string, url: string, extra: Partial<Favorite> = {}): Favorite {
  return { id, url, visitCount: 0, lastVisited: null, archivedAt: null, createdAt: NOW - 100 * DAY, groupId: 'g', position: 0, ...extra } as Favorite;
}

const lib = (favorites: Favorite[]): Library => ({ favorites }) as Library;
const ids = (list: Favorite[]): string[] => list.map((f) => f.id);

describe('Automatische Gruppen', () => {
  const data = lib([
    fav('oft', 'https://a.de', { visitCount: 9, lastVisited: NOW - 2 * DAY }),
    fav('selten', 'https://b.de', { visitCount: SMART_RULES.frequentMinVisits - 1, lastVisited: NOW - 40 * DAY }),
    fav('mittel', 'https://c.de', { visitCount: 4, lastVisited: NOW - 1 * DAY }),
    fav('nas', 'http://nas:5000'),
    fav('pi', 'https://pinnwand.pi5.lan'),
    fav('ip', 'http://192.168.178.49:8420'),
    fav('neu', 'https://d.de', { createdAt: NOW - 3 * DAY }),
    fav('neu-offen', 'https://e.de', { createdAt: NOW - 3 * DAY, visitCount: 1, lastVisited: NOW - DAY }),
    fav('datei', 'file:///Users/x/notiz.txt')
  ]);

  it('Häufig: ab der Mindestzahl, meistgenutzte zuerst', () => {
    expect(ids(smartFavorites(data, 'frequent', NOW))).toEqual(['oft', 'mittel']);
  });

  it('Zuletzt: nur im Zeitraum, jüngste zuerst', () => {
    expect(ids(smartFavorites(data, 'recent', NOW))).toEqual(['mittel', 'neu-offen', 'oft']);
  });

  it('Heimnetz: Namen ohne Punkt, .lan und private Adressen, keine Dateien', () => {
    expect(ids(smartFavorites(data, 'home', NOW)).sort()).toEqual(['ip', 'nas', 'pi']);
  });

  it('Eingang: neu und noch nie geöffnet', () => {
    expect(ids(smartFavorites(data, 'inbox', NOW))).toEqual(['neu']);
  });

  it('Zähler passen zu den Listen', () => {
    expect(smartCounts(data, NOW)).toEqual({ frequent: 2, recent: 3, home: 3, inbox: 1 });
  });
});

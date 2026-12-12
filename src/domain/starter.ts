/**
 * Startfavoriten: womit eine ganz neue Sammlung beginnt (Nutzer 12.12.2026, HELF-491). Nur beim allerersten Start ohne
 * Altdaten; wer einem Sync-Tresor beitritt, übernimmt dessen Stand vollständig, die Startfavoriten fallen dabei weg.
 * Hier und nur hier wird die Liste gepflegt.
 */
import { addFavorite } from './library';
import type { Library } from './types';

export const STARTER_FAVORITES: readonly { url: string; alias: string }[] = [
  { url: 'https://hallowelt42.github.io/RadioHub/radio', alias: 'RadioHub' }
];

/** Legt die Startfavoriten in der Standardgruppe an (die neue Sammlung ist sonst leer). */
export function addStarterFavorites(lib: Library, now: number): void {
  for (const starter of STARTER_FAVORITES) addFavorite(lib, { ...starter }, now);
}

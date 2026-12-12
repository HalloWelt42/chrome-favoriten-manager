/** Anordnung des Rasters beim Ziehen. Ohne Seiteneffekte, damit testbar. */
import type { Favorite } from '../domain/types';

export type GridEntry = { kind: 'favorite'; favorite: Favorite } | { kind: 'slot' };

/**
 * Ordnet die sichtbare Liste für die Anzeige an: der gezogene Favorit fehlt, an der
 * Einfügestelle steht eine Lücke. Die Länge bleibt gleich, die Seiten damit auch.
 * target ist die Einfügestelle in der Liste ohne den gezogenen Favoriten.
 */
export function arrange(list: readonly Favorite[], draggedId: string | null, target: number): GridEntry[] {
  const entries: GridEntry[] = list.map((favorite) => ({ kind: 'favorite', favorite }));
  if (draggedId === null) return entries;
  const from = list.findIndex((f) => f.id === draggedId);
  if (from < 0) return entries;
  entries.splice(from, 1);
  entries.splice(Math.max(0, Math.min(target, entries.length)), 0, { kind: 'slot' });
  return entries;
}

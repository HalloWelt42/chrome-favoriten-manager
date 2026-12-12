/**
 * Reihenfolge als Bruchindex: jeder Eintrag trägt einen Schlüssel, der sich als Zeichenkette
 * sortieren lässt ("a0" < "a0V" < "a1"). Verschieben vergibt nur dem bewegten Eintrag einen
 * neuen Schlüssel zwischen seinen Nachbarn; alle anderen bleiben unverändert. Damit können
 * zwei Geräte gleichzeitig umsortieren, ohne dass sich ihre Änderungen überschreiben.
 *
 * Gleiche Schlüssel (etwa nach dem Zusammenführen zweier Geräte) sind erlaubt; dann
 * entscheidet die Kennung. Wer zwischen zwei gleiche Schlüssel einfügen muss, bekommt die
 * betroffene Liste neu verschlüsselt.
 */
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

export type OrderKey = string;

export interface Ordered {
  id: string;
  order: OrderKey;
}

/** Sortierregel für alle geordneten Einträge; nur Zeichenvergleich, nie localeCompare. */
export function byOrder(a: Ordered, b: Ordered): number {
  if (a.order !== b.order) return a.order < b.order ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function isOrderKey(value: unknown): value is OrderKey {
  if (typeof value !== 'string' || value === '') return false;
  try {
    generateKeyBetween(value, null);
    return true;
  } catch {
    return false;
  }
}

/** Die ersten n Schlüssel einer frischen Liste ("a0", "a1", ...), für Übernahme und Neuverschlüsselung. */
export function sequenceKeys(n: number): OrderKey[] {
  return generateNKeysBetween(null, null, n);
}

/** Vergibt der Liste in ihrer jetzigen Reihenfolge frische, aufsteigende Schlüssel. */
export function rekey(items: Ordered[]): void {
  sequenceKeys(items.length).forEach((key, index) => {
    items[index]!.order = key;
  });
}

/**
 * Setzt `moving` (in dieser Reihenfolge) an Stelle `at` der sortierten Liste `others`, die
 * die bewegten Einträge nicht enthält. Nur die bewegten Einträge bekommen neue Schlüssel,
 * außer die Nachbarn haben denselben Schlüssel: dann wird die ganze Liste neu verschlüsselt.
 */
export function placeAt(others: Ordered[], moving: Ordered[], at: number): void {
  if (moving.length === 0) return;
  const index = Math.max(0, Math.min(others.length, at));
  const prev = others[index - 1]?.order ?? null;
  const next = others[index]?.order ?? null;
  if (prev !== null && next !== null && prev >= next) {
    rekey([...others.slice(0, index), ...moving, ...others.slice(index)]);
    return;
  }
  generateNKeysBetween(prev, next, moving.length).forEach((key, i) => {
    moving[i]!.order = key;
  });
}

/** Schlüssel hinter dem größten vorhandenen, für Anhängen ans Ende. */
export function keyAfter(items: Ordered[]): OrderKey {
  let last: OrderKey | null = null;
  for (const item of items) if (last === null || item.order > last) last = item.order;
  return generateKeyBetween(last, null);
}

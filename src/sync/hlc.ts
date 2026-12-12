/**
 * Hybrid Logical Clock: Zeitstempel aus Uhrzeit, Zähler und Gerätekennung.
 *
 * Als Zeichenkette "<ms>-<zähler>-<gerät>" mit fester Breite (Basis 36), damit ein
 * einfacher Zeichenvergleich die zeitliche Ordnung ergibt. Gehen Uhren zweier Geräte
 * auseinander, bleibt die Ordnung trotzdem kausal: Wer eine fremde Änderung gesehen hat,
 * stempelt danach immer später.
 */

export type Hlc = string;

export interface Clock {
  ms: number;
  counter: number;
}

const MS_WIDTH = 11;
const COUNTER_WIDTH = 5;
const MAX_COUNTER = 36 ** COUNTER_WIDTH - 1;

/** Stempel für alles, dessen Herkunft unbekannt ist; verliert gegen jeden echten Stempel. */
export const ORIGIN: Hlc = formatHlc(0, 0, '0');

export function formatHlc(ms: number, counter: number, node: string): Hlc {
  return `${Math.max(0, Math.trunc(ms)).toString(36).padStart(MS_WIDTH, '0')}-${counter.toString(36).padStart(COUNTER_WIDTH, '0')}-${node}`;
}

export function parseHlc(stamp: Hlc): (Clock & { node: string }) | null {
  const match = /^([0-9a-z]{11})-([0-9a-z]{5})-(.+)$/.exec(stamp);
  if (!match) return null;
  return { ms: parseInt(match[1]!, 36), counter: parseInt(match[2]!, 36), node: match[3]! };
}

/** Millisekunden eines Stempels (für Anzeige und als Ersatz für updatedAt). */
export function hlcTime(stamp: Hlc): number {
  return parseHlc(stamp)?.ms ?? 0;
}

/** Stempel für ein Ereignis auf diesem Gerät. */
export function tick(clock: Clock, now: number, node: string): { clock: Clock; stamp: Hlc } {
  const next = now > clock.ms ? { ms: now, counter: 0 } : { ms: clock.ms, counter: clock.counter + 1 };
  if (next.counter > MAX_COUNTER) {
    next.ms += 1;
    next.counter = 0;
  }
  return { clock: next, stamp: formatHlc(next.ms, next.counter, node) };
}

/** Uhr nach dem Empfang eines fremden Stempels: danach stempelt dieses Gerät später. */
export function receive(clock: Clock, remote: Hlc): Clock {
  const parsed = parseHlc(remote);
  if (!parsed) return clock;
  if (parsed.ms > clock.ms) return { ms: parsed.ms, counter: parsed.counter };
  if (parsed.ms === clock.ms && parsed.counter > clock.counter) return { ms: clock.ms, counter: parsed.counter };
  return clock;
}

export const later = (a: Hlc, b: Hlc): Hlc => (a > b ? a : b);

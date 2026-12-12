/**
 * Sync der Webseite. Ohne Service Worker gleicht die Seite selbst ab: beim Öffnen, wenn sie
 * wieder sichtbar wird, alle paar Minuten und kurz nach jeder Änderung. Mehrere offene Tabs
 * stören sich nicht, der Abgleich läuft browserweit nur einmal (Web Locks).
 */
import { sync } from '../app/services';
import { SYNC_KEY } from '../data/repository';
import { platform } from '../platform';

const PERIOD_MS = 5 * 60_000;
const DEBOUNCE_MS = 4000;

let started = false;

export function startSyncLoop(): void {
  if (started) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (delay = DEBOUNCE_MS): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void sync.run(), delay);
  };
  platform.kv.onChanged((changes) => {
    if (SYNC_KEY in changes) soon();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') soon(0);
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void sync.run();
  }, PERIOD_MS);
  soon(0);
}

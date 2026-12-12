/**
 * Erster Abgleich mit dem echten Bestand gegen einen Server mit seinen Vorgabegrenzen (HELF-477).
 * Bewusst ohne gelockerte Grenzen: ein Prüfserver mit hoher Anfragegrenze hätte die Falle verdeckt.
 *
 * Aufruf: FAVGRID_SYNC_SERVER=http://127.0.0.1:41031 node tools/e2e/sync-bestand.mjs
 */
import { createTestVault } from './web-tresor.mjs';

const SERVER = process.env.FAVGRID_SYNC_SERVER ?? 'http://127.0.0.1:41031';
const info = await (await fetch(`${SERVER}/v1/info`)).json();
const failures = [];
const check = (text, ok) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures.push(text);
};
check(`Server mit Vorgabegrenzen (${info.grenzen.anfragen_je_minute} offene Aufrufe je Minute)`, info.grenzen.anfragen_je_minute === 600);
const start = Date.now();
const { dev, vault, token, favorites } = await createTestVault(SERVER);
try {
  const status = await dev.worker.evaluate(async () => (await chrome.storage.local.get('syncStatus')).syncStatus);
  const stand = await (await fetch(`${SERVER}/v1/tresore/${vault}/stand`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const r = status.lastResult ?? {};
  check(`erster Abgleich ohne Fehler (${status.lastError?.code ?? 'kein Fehler'})`, !status.lastError);
  check(`${favorites} Favoriten, ${stand.bilder} Bilder auf dem Server nach ${((Date.now() - start) / 1000).toFixed(0)} s`, stand.bilder > 100);
  check(`${r.imagesTooLarge ?? 0} Bilder zu groß`, (r.imagesTooLarge ?? 0) === 0);
  check(`auf dem Server ${(stand.bytes / 1e6).toFixed(1)} MB`, stand.bytes > 0);
} finally {
  const weg = await fetch(`${SERVER}/v1/tresore/${vault}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  check(`Prüftresor entfernt (${weg.status})`, weg.status === 204);
  await dev.context.close();
}
console.log(failures.length ? `${failures.length} Prüfungen fehlgeschlagen` : 'Erster Abgleich mit echtem Bestand: in Ordnung');
process.exit(failures.length ? 1 : 0);

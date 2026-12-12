/**
 * Die Webseite ganz ohne Erweiterung (HELF-475): Ein Telefon startet ohne Tresor, legt einen
 * Favoriten an und richtet selbst einen neuen Tresor auf dem Server ein, der die Seite ausliefert.
 * Ein zweites Gerät (Webseite am Rechner) holt sich auf dem Telefon einen Code und tritt bei; danach
 * stehen dieselben Favoriten auf beiden. Bilder in .test-daten/bilder/allein.
 *
 * Aufruf: FAVGRID_WEB=http://127.0.0.1:41030 node tools/e2e/web-allein.mjs
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, webkit } from 'playwright-core';
import { findChromium, TEST_DIR } from './browser.mjs';
import { closeDialogs, openSyncSetup } from './web-tresor.mjs';

const WEB = process.env.FAVGRID_WEB ?? 'http://127.0.0.1:41030';
const SHOTS = join(TEST_DIR, 'bilder', 'allein');
const PASS = 'nur dieses telefon und sonst nichts';
const URL_EINS = 'https://example.org/allein-eins';
mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (text, ok) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures.push(text);
};

const wk = await webkit.launch({ executablePath: process.env.FAVGRID_WEBKIT || undefined });
const cr = await chromium.launch({ executablePath: findChromium() });
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
};
let vault = null;

try {
  const p = await (await wk.newContext({ ...devices['iPhone 13'] })).newPage();
  watch(p, 'Telefon');
  await p.goto(WEB);
  await p.waitForSelector('[data-action="add"]', { timeout: 20000 });
  check('Telefon startet ohne Tresor und ohne Code', (await p.locator('#join-code').count()) === 0);
  await p.screenshot({ path: join(SHOTS, '01-start-ohne-tresor.png') });

  // Favorit nur in diesem Gerät anlegen.
  await p.locator('[data-action="add"]').click();
  await p.locator('input[type="url"]').fill(URL_EINS);
  await p.locator('button[type="submit"][form="mobile-favorite-form"]').click();
  await p.waitForSelector('.frame .tile', { timeout: 10000 });
  check('Favorit lokal angelegt', (await p.locator('.frame .tile').count()) === 1);

  // Neuen Tresor vom Telefon aus anlegen.
  await openSyncSetup(p, { phone: true });
  const fest = await p.locator('#sync-url').evaluate((el) => [el.value, el.readOnly]);
  check(`Adresse steht fest auf dem eigenen Server (${fest[0]})`, fest[0] === new URL(WEB).origin && fest[1] === true);
  await p.locator('.wizard [data-mode="new"]').click();
  await p.waitForSelector('.probe.ok', { timeout: 10000 });
  await p.screenshot({ path: join(SHOTS, '02-einrichtung.png') });
  await p.locator('#sync-device').fill('iPhone · allein');
  await p.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await p.locator('#sync-pass1').fill(PASS);
  await p.locator('#sync-pass2').fill(PASS);
  await p.locator('.wizard footer button', { hasText: 'Schlüssel erzeugen' }).click();
  await p.waitForSelector('[data-recovery]', { timeout: 30000 });
  await p.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await p.locator('[data-consent]').check();
  await p.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
  await p.waitForSelector('[data-sync-done]', { timeout: 120000 });
  await p.screenshot({ path: join(SHOTS, '03-tresor-angelegt.png') });
  await closeDialogs(p);
  check('Tresor vom Telefon angelegt, erster Abgleich durch', true);

  // Code für ein weiteres Gerät holen (Mehr, Geräte).
  await p.locator('[data-tab="more"]').click();
  await p.locator('button.row', { hasText: 'Geräte' }).click();
  await p.locator('button', { hasText: 'Gerät hinzufügen' }).click();
  const code = (await p.locator('[data-pairing-code]').textContent({ timeout: 10000 })).trim();
  check(`Kopplungscode am Telefon: ${code}`, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code));
  await p.screenshot({ path: join(SHOTS, '04-code.png') });

  // Webseite am Rechner tritt mit diesem Code bei.
  const d = await (await cr.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  watch(d, 'Rechner');
  await d.goto(WEB);
  await d.waitForSelector('.sidebar');
  await openSyncSetup(d);
  await d.locator('.wizard [data-mode="join"]').click();
  await d.waitForSelector('.probe.ok', { timeout: 10000 });
  await d.locator('#sync-device').fill('Rechner · allein');
  await d.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await d.locator('#sync-code').fill(code);
  await d.locator('#sync-secret').fill(PASS);
  await d.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await d.locator('[data-consent]').check();
  await d.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
  await d.waitForSelector('[data-sync-done]', { timeout: 120000 });
  await closeDialogs(d);
  await d.waitForSelector('.tile', { timeout: 20000 });
  const titel = await d.locator('.tile').evaluateAll((ts) => ts.map((t) => t.textContent ?? ''));
  // Das Telefon begann mit dem Startfavoriten (src/domain/starter.ts) und legte example.org dazu.
  check(`Rechner sieht die Favoriten vom Telefon (${titel.length} Kacheln)`, titel.length === 2 && titel.some((x) => x.includes('example.org')) && titel.some((x) => x.includes('RadioHub')));
  await d.screenshot({ path: join(SHOTS, '05-rechner.png') });

  vault = await p.evaluate(async () => {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('favgrid-web');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names[0], 'readonly');
    const value = await new Promise((ok) => {
      const r = tx.objectStore(names[0]).get('syncConnection');
      r.onsuccess = () => ok(r.result);
    });
    return value ? { url: value.url, vault: value.vault, token: value.token } : null;
  });
} finally {
  // Eigenen Prüftresor wieder entfernen.
  if (vault) {
    const r = await fetch(`${vault.url}/v1/tresore/${vault.vault}`, { method: 'DELETE', headers: { Authorization: `Bearer ${vault.token}` } });
    check(`Prüftresor entfernt (${r.status})`, r.status === 204);
  }
  await wk.close();
  await cr.close();
}

check(`keine Fehler in der Konsole${errors.length ? `: ${errors.join(' / ')}` : ''}`, errors.length === 0);
console.log(failures.length ? `${failures.length} Prüfungen fehlgeschlagen` : 'Webseite ohne Erweiterung: in Ordnung');
process.exit(failures.length ? 1 : 0);

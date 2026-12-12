/**
 * Legt für Prüfungen der Webseite einen Testtresor mit den echten Altdaten an: ein Profil der
 * Erweiterung richtet den Sync gegen den angegebenen Server ein. Der Zugang landet in
 * .test-daten/web-tresor.json; damit lassen sich weitere Kopplungscodes holen
 * (node tools/e2e/web-tresor.mjs code).
 *
 * Aufruf: FAVGRID_SYNC_SERVER=http://127.0.0.1:41030 node tools/e2e/web-tresor.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, seedLegacy, TEST_DIR } from './browser.mjs';

const SERVER = process.env.FAVGRID_SYNC_SERVER ?? 'http://127.0.0.1:41030';
export const PASSPHRASE = 'ein langer satz zum testen';
const FILE = join(TEST_DIR, 'web-tresor.json');

export async function pairingCode() {
  const access = JSON.parse(readFileSync(FILE, 'utf8'));
  const r = await fetch(`${access.url}/v1/tresore/${access.vault}/kopplungen`, { method: 'POST', headers: { Authorization: `Bearer ${access.token}` } });
  if (!r.ok) throw new Error(`Kopplung: ${r.status}`);
  return (await r.json()).code;
}

/**
 * Webseite mit dem Testtresor verbinden, über die Einrichtung wie ein Mensch: am Telefon unter
 * Mehr, sonst über die Sync-Lampe; dann "Mit Code verbinden", Code und Passphrase, Zustimmung.
 */
export async function joinWeb(page, name, { phone = false } = {}) {
  await openSyncSetup(page, { phone });
  await page.locator('.wizard [data-mode="join"]').click();
  await page.waitForSelector('.probe.ok', { timeout: 10000 });
  await page.locator('#sync-device').fill(name);
  await page.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await page.locator('#sync-code').fill(await pairingCode());
  await page.locator('#sync-secret').fill(PASSPHRASE);
  await page.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await page.locator('[data-consent]').check();
  await page.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
  await page.waitForSelector('[data-sync-done]', { timeout: 120000 });
  await closeDialogs(page);
  // Die Einstellungsleiste bleibt nach der Einrichtung offen; für die weiteren Schritte schließen.
  if (await page.locator('aside.panel .close').count()) await page.locator('aside.panel .close').click();
}

/** Öffnet die Sync-Einrichtung der Webseite (gleiche Herkunft, Adresse steht fest). */
export async function openSyncSetup(page, { phone = false } = {}) {
  await closeDialogs(page);
  if (phone) {
    await page.locator('[data-tab="more"]').click();
    await page.locator('button.row', { hasText: 'Sync einrichten' }).click();
  } else {
    await page.locator('.hint-bar button', { hasText: 'Nicht jetzt' }).click({ timeout: 1500 }).catch(() => undefined);
    await page.locator('[data-action="sync"]').click();
    await page.locator('.panel button', { hasText: 'Sync einrichten' }).click();
  }
  await page.waitForSelector('.wizard');
}

export async function closeDialogs(page) {
  for (let i = 0; i < 4 && (await page.locator('.backdrop').count()) > 0; i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
}

export async function createTestVault(server = SERVER) {
  const dev = await launch({ dist: join(TEST_DIR, 'dist-e2e'), profileName: 'profil-web-a' });
  try {
    await seedLegacy(dev.worker, JSON.parse(readFileSync(join(TEST_DIR, 'echt-3.1.1.json'), 'utf8')));
    const page = await dev.context.newPage();
    await page.goto(dev.url('newtab/index.html'));
    await page.waitForSelector('.tile');
    await page.locator('.hint-bar button', { hasText: 'Nicht jetzt' }).click().catch(() => undefined);
    await page.locator('[data-action="sync"]').click();
    await page.locator('.panel button', { hasText: 'Sync einrichten' }).click();
    await page.locator('.wizard [data-mode="new"]').click();
    await page.locator('#sync-url').fill(server);
    await page.waitForSelector('.probe.ok', { timeout: 5000 });
    await page.locator('.wizard footer button', { hasText: 'Weiter' }).click();
    await page.locator('#sync-pass1').fill(PASSPHRASE);
    await page.locator('#sync-pass2').fill(PASSPHRASE);
    await page.locator('.wizard footer button', { hasText: 'Schlüssel erzeugen' }).click();
    await page.waitForSelector('[data-recovery]', { timeout: 15000 });
    await page.locator('.wizard footer button', { hasText: 'Weiter' }).click();
    await page.locator('[data-consent]').check();
    await page.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
    await page.waitForSelector('[data-sync-done]', { timeout: 120000 });
    const c = await dev.worker.evaluate(async () => (await chrome.storage.local.get('syncConnection')).syncConnection);
    const lib = await dev.worker.evaluate(async () => (await chrome.storage.local.get('library')).library);
    const access = { url: server, vault: c.vault, token: c.token, favorites: lib.favorites.length, groups: lib.groups.length };
    writeFileSync(FILE, JSON.stringify(access, null, 2));
    return { ...access, dev };
  } catch (e) {
    await dev.context.close();
    throw e;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2] === 'code') {
    console.log(await pairingCode());
  } else {
    const { dev, ...access } = await createTestVault();
    await dev.context.close();
    console.log(JSON.stringify({ ...access, token: '***' }));
    console.log('Code:', await pairingCode());
  }
}

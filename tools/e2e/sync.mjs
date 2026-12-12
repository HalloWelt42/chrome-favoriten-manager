/**
 * Sync Ende zu Ende: echter Sync-Server (server/), zwei Browserprofile als zwei Geräte.
 * Gerät A legt mit den echten Altdaten einen Tresor an, B tritt per Code bei und übernimmt
 * den Stand, eine Änderung auf B kommt bei A an. Bilder der Schritte in .test-daten/bilder.
 *
 * Vorher: npx vite build --mode e2e und im Ordner server: uv sync
 * Aufruf: node tools/e2e/sync.mjs
 * Gegen einen laufenden Server (der Testtresor wird am Ende gelöscht):
 *   FAVGRID_SYNC_SERVER=https://sync.example node tools/e2e/sync.mjs
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launch, seedLegacy, TEST_DIR, watchErrors } from './browser.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const PORT = 41020;
const REMOTE = process.env.FAVGRID_SYNC_SERVER ?? '';
const SERVER = REMOTE || `http://127.0.0.1:${PORT}`;
const PASSPHRASE = 'ein langer satz zum testen';

const checks = [];
const errors = [];
function check(name, ok, detail = '') {
  checks.push(ok);
  console.log(`${ok ? 'OK  ' : 'FEHLT'} ${name}${detail ? ` - ${detail}` : ''}`);
}

mkdirSync(join(TEST_DIR, 'bilder'), { recursive: true });
const shot = (page, name) => page.screenshot({ path: join(TEST_DIR, 'bilder', `${name}.png`) });

const daten = mkdtempSync(join(tmpdir(), 'favgrid-sync-'));
const server = REMOTE ? null : spawn(join(ROOT, 'server/.venv/bin/python'), ['-m', 'favgrid_sync'], {
  cwd: join(ROOT, 'server'),
  env: { ...process.env, FAVGRID_HOST: '127.0.0.1', FAVGRID_PORT: String(PORT), FAVGRID_DATEN: daten },
  stdio: ['ignore', 'ignore', 'pipe']
});
for (let i = 0; i < 50; i++) {
  if (await fetch(`${SERVER}/v1/info`).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 200));
}

async function device(profileName) {
  const dev = await launch({ dist: join(TEST_DIR, 'dist-e2e'), profileName });
  const lib = () => dev.worker.evaluate(async () => (await chrome.storage.local.get('library')).library);
  return { ...dev, lib };
}

async function openPage(dev) {
  const page = await dev.context.newPage();
  watchErrors(page, errors);
  await page.goto(dev.url('newtab/index.html'));
  await page.waitForSelector('.sidebar');
  await page.locator('.hint-bar button', { hasText: 'Nicht jetzt' }).click().catch(() => undefined);
  return page;
}

async function openWizard(page) {
  await page.locator('[data-action="sync"]').click();
  await page.locator('.panel button', { hasText: 'Sync einrichten' }).click();
  await page.waitForSelector('.wizard');
}

async function wayStep(page, mode) {
  await page.locator(`.wizard [data-mode="${mode}"]`).click();
  await page.locator('#sync-url').fill(SERVER);
  await page.waitForSelector('.probe.ok', { timeout: 5000 });
}

const a = await device('profil-a');
const b = await device('profil-b');
try {
  // Gerät A: echte Altdaten, neuer Tresor
  await seedLegacy(a.worker, JSON.parse(readFileSync(join(TEST_DIR, 'echt-3.1.1.json'), 'utf8')));
  const pa = await openPage(a);
  await pa.waitForSelector('.tile');
  check('Lampe zeigt "Nur lokal"', (await pa.locator('[data-action="sync"]').textContent()).includes('Nur lokal'));
  await openWizard(pa);
  await wayStep(pa, 'new');
  await shot(pa, 'sync-1-weg');
  await pa.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await pa.locator('#sync-pass1').fill(PASSPHRASE);
  await pa.locator('#sync-pass2').fill(PASSPHRASE);
  await pa.locator('.wizard footer button', { hasText: 'Schlüssel erzeugen' }).click();
  await pa.waitForSelector('[data-recovery]', { timeout: 15000 });
  const recovery = (await pa.locator('[data-recovery]').textContent()).trim();
  check('Wiederherstellungsschlüssel erzeugt', /^[0-9A-Z]{4}(-[0-9A-Z]{4}){7}$/.test(recovery), recovery);
  await shot(pa, 'sync-2-schluessel');
  await pa.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await shot(pa, 'sync-3-freigabe');
  check('Starten erst nach Zustimmung', await pa.locator('.wizard footer button', { hasText: 'Sync starten' }).isDisabled());
  await pa.locator('[data-consent]').check();
  const t0 = Date.now();
  await pa.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
  await pa.waitForSelector('[data-sync-done]', { timeout: 120000 });
  check('Erster Abgleich auf A fertig', true, `${Date.now() - t0} ms`);
  await shot(pa, 'sync-4-abgleich');
  await pa.locator('.wizard footer button', { hasText: 'Schließen' }).click();
  const libA = await a.lib();

  // Was liegt beim Server? Nur Chiffrat.
  const access = await a.worker.evaluate(async () => (await chrome.storage.local.get('syncConnection')).syncConnection);
  const auth = { Authorization: `Bearer ${access.token}` };
  const stand = await (await fetch(`${SERVER}/v1/tresore/${access.vault}/stand`, { headers: auth })).json();
  check('Server hat Block und Bilder', stand.bloecke >= 1 && stand.bilder > 0, JSON.stringify(stand));
  const blocks = await (await fetch(`${SERVER}/v1/tresore/${access.vault}/aenderungen`, { headers: auth })).json();
  const raw = Buffer.from(blocks.bloecke[0].inhalt, 'base64').toString('latin1');
  check('Server sieht keine Adressen', !raw.includes('http'));

  // Kopplungscode auf A
  await pa.waitForSelector('.panel [data-action="sync"], .panel');
  await pa.locator('.panel button', { hasText: 'Gerät hinzufügen' }).click();
  await pa.waitForSelector('[data-pairing-code]');
  const code = (await pa.locator('[data-pairing-code]').textContent()).trim();
  check('Kopplungscode angezeigt', /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(code), code);
  await shot(pa, 'sync-5-einstellungen');

  // Gerät B: leer, tritt bei
  const pb = await openPage(b);
  await openWizard(pb);
  await wayStep(pb, 'join');
  await pb.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await pb.locator('#sync-code').fill(code);
  await pb.locator('#sync-secret').fill('falsche passphrase hier');
  await pb.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await pb.waitForSelector('.wizard .error');
  check('Falsche Passphrase wird abgelehnt', (await pb.locator('.wizard .error').textContent()).includes('passt nicht'));
  await pb.locator('#sync-secret').fill(PASSPHRASE);
  await pb.locator('.wizard footer button', { hasText: 'Weiter' }).click();
  await pb.locator('[data-consent]').check();
  await pb.locator('.wizard footer button', { hasText: 'Sync starten' }).click();
  await pb.waitForSelector('[data-sync-done]', { timeout: 120000 });
  await pb.locator('.wizard footer button', { hasText: 'Schließen' }).click();
  const libB = await b.lib();
  check('B hat alle Favoriten von A', libB.favorites.length === libA.favorites.length, `${libB.favorites.length} / ${libA.favorites.length}`);
  check('B hat alle Gruppen von A', libB.groups.length === libA.groups.length, `${libB.groups.length} / ${libA.groups.length}`);
  const urlsA = new Set(libA.favorites.map((f) => `${f.id}|${f.url}|${f.alias}|${f.groupId}|${f.order}`));
  check('Favoriten auf B gleichen A in Adresse, Name, Gruppe, Platz', libB.favorites.every((f) => urlsA.has(`${f.id}|${f.url}|${f.alias}|${f.groupId}|${f.order}`)));
  const refsB = libB.favorites.map((f) => f.icon.ref).filter(Boolean);
  const present = await b.worker.evaluate(async (refs) => {
    const db = await new Promise((res) => { const r = indexedDB.open('favgrid'); r.onsuccess = () => res(r.result); });
    let n = 0;
    for (const ref of refs) {
      n += await new Promise((res) => { const q = db.transaction('assets').objectStore('assets').get(ref); q.onsuccess = () => res(q.result ? 1 : 0); q.onerror = () => res(0); });
    }
    return n;
  }, refsB);
  const countAssets = (dev, refs) => dev.worker.evaluate(async (refs) => {
    const db = await new Promise((res) => { const r = indexedDB.open('favgrid'); r.onsuccess = () => res(r.result); });
    let n = 0;
    for (const ref of refs) {
      n += await new Promise((res) => { const q = db.transaction('assets').objectStore('assets').get(ref); q.onsuccess = () => res(q.result ? 1 : 0); q.onerror = () => res(0); });
    }
    return n;
  }, refs);
  const uniqueA = [...new Set((await a.lib()).favorites.map((f) => f.icon.ref).filter(Boolean))];
  const uniqueB = [...new Set(refsB)];
  console.log('Bilder', { verweiseA: uniqueA.length, vorhandenA: await countAssets(a, uniqueA), verweiseB: uniqueB.length, vorhandenB: await countAssets(b, uniqueB), statusB: JSON.stringify((await b.worker.evaluate(async () => (await chrome.storage.local.get('syncStatus')).syncStatus)).lastResult) });
  check('Icons auf B angekommen', present === refsB.length, `${present} / ${refsB.length}`);
  await pb.reload();
  await pb.waitForSelector('.tile');
  await shot(pb, 'sync-6-geraet-b');

  // Änderung auf B kommt bei A an
  const tile = pb.locator('.tile').first();
  const favId = await tile.getAttribute('data-favorite-id');
  await tile.hover();
  await tile.locator('.action.edit').click();
  await pb.locator('.dialog input[type=text]').nth(1).fill('Von Gerät B');
  await pb.locator('.dialog footer button', { hasText: 'Speichern' }).click();
  await pb.waitForTimeout(500);
  await b.worker.evaluate(() => undefined);
  // B gleicht nach kurzer Ruhe selbst ab; A holt mit "Jetzt".
  let arrived = false;
  for (let i = 0; i < 30 && !arrived; i++) {
    await pa.waitForTimeout(1000);
    await pa.locator('.panel button', { hasText: 'Jetzt' }).click().catch(() => undefined);
    arrived = (await a.lib()).favorites.find((f) => f.id === favId)?.alias === 'Von Gerät B';
  }
  check('Änderung von B kommt bei A an', arrived, favId ?? '');
  await shot(pa, 'sync-7-angekommen');
  const status = await a.worker.evaluate(async () => (await chrome.storage.local.get('syncStatus')).syncStatus);
  check('A meldet keinen Fehler', !status.lastError, JSON.stringify(status.lastError));

  // Aufräumen über die Bedienung: Daten auf dem Server löschen
  await pa.locator('.panel button', { hasText: 'Daten auf Server löschen' }).click();
  await pa.locator('.dialog footer button', { hasText: 'Endgültig löschen' }).click();
  await pa.waitForSelector('.panel button:has-text("Sync einrichten")');
  const gone = await fetch(`${SERVER}/v1/tresore/${access.vault}/stand`, { headers: auth });
  check('Tresor auf dem Server gelöscht', gone.status === 401, String(gone.status));
  await shot(pa, 'sync-8-geloescht');
} catch (error) {
  console.error(error);
  checks.push(false);
} finally {
  await a.context.close();
  await b.context.close();
  server?.kill();
}

const relevant = errors.filter((e) => !e.includes('favicon') && !e.includes('net::ERR'));
check('Keine Fehler in der Konsole', relevant.length === 0, relevant.slice(0, 5).join(' | '));
const failed = checks.filter((c) => !c).length;
console.log(failed === 0 ? `\nAlle ${checks.length} Prüfungen bestanden.` : `\n${failed} von ${checks.length} Prüfungen fehlgeschlagen.`);
process.exit(failed === 0 ? 0 : 1);

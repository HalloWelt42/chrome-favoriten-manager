/**
 * Prüft die Regeln für eingehende Änderungen (HELF-457) mit drei Geräten am Prüfserver:
 * die Erweiterung (A) legt eine große Gruppe in den Papierkorb, das Telefon (P, WebKit) und
 * die breite Webseite (D, Chromium) bekommen die Rückfrage. P verwirft, D übernimmt. Danach
 * leert A den Papierkorb; D behält alles im eigenen Papierkorb (gekennzeichnet), P fragt neu.
 * Bilder landen in .test-daten/bilder/rueckfrage.
 *
 * Aufruf: FAVGRID_WEB=http://127.0.0.1:41030 node tools/e2e/web-rueckfrage.mjs
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, webkit } from 'playwright-core';
import { findChromium, TEST_DIR } from './browser.mjs';
import { createTestVault, joinWeb } from './web-tresor.mjs';

const WEB = process.env.FAVGRID_WEB ?? 'http://127.0.0.1:41030';
const SHOTS = join(TEST_DIR, 'bilder', 'rueckfrage');
mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (text, ok) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures.push(text);
};

async function joinVault(page, name, phone) {
  await page.goto(WEB);
  await joinWeb(page, name, { phone });
  if (phone) await page.locator('[data-tab="start"]').click();
  await page.waitForSelector('.tile', { timeout: 60000 });
}

const { dev: a } = await createTestVault(WEB);
const wk = await webkit.launch({ executablePath: process.env.FAVGRID_WEBKIT || undefined });
const cr = await chromium.launch({ executablePath: findChromium() });
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
};

try {
  const p = await (await wk.newContext({ ...devices['iPhone 13'] })).newPage();
  const d = await (await cr.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  watch(p, 'Telefon');
  watch(d, 'Webseite');
  await joinVault(p, 'iPhone · Rückfrage', true);
  await joinVault(d, 'Webseite · Rückfrage', false);

  // A: größte Gruppe (ohne Standard) in den Papierkorb und abgleichen.
  const pa = a.context.pages().find((x) => x.url().includes('newtab')) ?? (await a.context.newPage());
  const lib = await a.worker.evaluate(async () => (await chrome.storage.local.get('library')).library);
  const sizes = lib.groups.filter((g) => !g.isDefault).map((g) => [g, lib.favorites.filter((f) => f.groupId === g.id).length]);
  const [group, size] = sizes.sort((x, y) => y[1] - x[1])[0];
  check(`Gruppe "${group.name}" mit ${size} Favoriten gewählt (mehr als 10)`, size > 10);
  // Einrichtung und Einstellungen schließen.
  for (let i = 0; i < 3 && (await pa.locator('.backdrop').count()) > 0; i++) {
    await pa.keyboard.press('Escape');
    await pa.waitForTimeout(200);
  }
  await pa.locator('.sidebar .entry.group', { hasText: group.name }).first().click({ button: 'right' });
  await pa.locator('.menu button', { hasText: 'Gruppe in den Papierkorb' }).click();
  await pa.locator('.dialog footer button', { hasText: 'Gruppe in den Papierkorb' }).click();
  const syncA = async () => {
    await pa.locator('[data-action="sync"]').click();
    await pa.locator('.panel button', { hasText: 'Jetzt' }).first().click();
    await pa.waitForTimeout(1500);
    await pa.keyboard.press('Escape');
  };
  await syncA();

  // P: abgleichen, Lampe und Zeile auf Mehr, Rückfrage als Seite, verwerfen.
  await p.locator('[data-action="sync"]').tap();
  await p.locator('[data-action="sync-now"]').tap();
  await p.waitForSelector('.pille.sync.waiting', { timeout: 20000 });
  const lampP = (await p.locator('.pille.sync').innerText()).trim();
  check(`Telefon: Lampe zeigt "${lampP}"`, lampP === `${size + 1} warten`);
  await p.screenshot({ path: join(SHOTS, '01-telefon-mehr.png') });
  await p.locator('button.row.notice').tap();
  await p.waitForSelector('[data-action="review-accept"]');
  const tabsP = await p.locator('[role="tab"]').allInnerTexts();
  check(`Telefon: Reiter ${tabsP.map((x) => x.replace(/\s+/g, ' ')).join(' | ')}`, tabsP.length === 1 && tabsP[0].includes(String(size + 1)));
  await p.waitForTimeout(300);
  await p.screenshot({ path: join(SHOTS, '02-telefon-rueckfrage.png') });
  await p.locator('[data-action="review-discard"]').tap();
  await p.waitForSelector('.pille.sync.ok', { timeout: 20000 });
  await p.locator('.bar button, nav button', { hasText: 'Start' }).first().tap();
  await p.locator('[aria-label="Alle Gruppen"]').tap();
  const groupsP = await p.locator('.sheet').innerText();
  check('Telefon: nach Verwerfen ist die Gruppe noch da', groupsP.includes(group.name));
  await p.keyboard.press('Escape');

  // D: abgleichen (die Webseite holt oft schon selbst ab, dann öffnet die Lampe gleich die Rückfrage),
  // Lampe im Kopf, Dialog, übernehmen.
  await d.locator('[data-action="sync"]').click();
  const opened = await d.waitForSelector('aside.panel button:has-text("Jetzt"), .dialog [role="tab"]', { timeout: 10000 });
  if ((await opened.getAttribute('role')) !== 'tab') await opened.click();
  await d.keyboard.press('Escape');
  await d.waitForSelector('[data-action="sync"].waiting', { timeout: 20000 });
  check(`Webseite: Lampe zeigt "${(await d.locator('[data-action="sync"]').innerText()).trim()}"`, true);
  await d.locator('[data-action="sync"]').click();
  await d.waitForSelector('.dialog [role="tab"]');
  await d.waitForTimeout(300);
  await d.screenshot({ path: join(SHOTS, '03-webseite-dialog.png') });
  await d.locator('.dialog footer button', { hasText: 'Übernehmen' }).click();
  const gone = await d
    .waitForFunction((name) => !document.querySelector('.sidebar')?.textContent?.includes(name), group.name, { timeout: 20000 })
    .then(() => true, () => false);
  check('Webseite: nach Übernehmen ist die Gruppe weg', gone);
  await d.waitForSelector('[data-action="sync"].ok', { timeout: 20000 });

  // A leert den Papierkorb: D behält die Gruppe im eigenen Papierkorb, ohne Rückfrage.
  await pa.locator('[data-action="trash"], .sidebar .entry', { hasText: 'Papierkorb' }).first().click();
  await pa.locator('.dialog footer button', { hasText: 'Papierkorb leeren' }).click();
  await pa.locator('.dialog .confirm button', { hasText: 'Endgültig' }).click();
  await pa.keyboard.press('Escape');
  await syncA();
  await d.locator('[data-action="sync"]').click();
  await d.locator('.panel button', { hasText: 'Jetzt' }).first().click();
  await d.waitForTimeout(1500);
  await d.keyboard.press('Escape');
  check('Webseite: Leeren des Papierkorbs fragt nicht', (await d.locator('[data-action="sync"].waiting').count()) === 0);
  await d.locator('.sidebar .entry', { hasText: 'Papierkorb' }).first().click();
  await d.waitForSelector('.dialog .list');
  const marks = await d.locator('.by-sync').count();
  check(`Webseite: ${marks} Einträge "Vom Abgleich entfernt" im Papierkorb`, marks >= 1);
  await d.waitForTimeout(600);
  await d.screenshot({ path: join(SHOTS, '04-webseite-papierkorb.png') });

  // P sieht die Gruppe noch und wird für das endgültige Entfernen neu gefragt.
  await p.locator('[data-action="sync"]').tap();
  await p.locator('[data-action="sync-now"]').tap();
  await p.waitForSelector('.pille.sync.waiting', { timeout: 20000 });
  await p.locator('button.row.notice').tap();
  await p.locator('[data-action="review-accept"]').tap();
  await p.waitForSelector('.pille.sync.ok', { timeout: 20000 });
  check('Telefon: für das endgültige Entfernen neu gefragt und übernommen', true);
  await p.locator('button.row', { hasText: 'Papierkorb' }).tap();
  // Am Telefon steht die Kennzeichnung in der Detailzeile des Eintrags.
  const bySync = p.locator('.row', { hasText: 'Vom Abgleich entfernt' });
  await bySync.first().waitFor();
  check(`Telefon: ${await bySync.count()} Einträge gekennzeichnet`, (await bySync.count()) >= 1);
  await p.waitForTimeout(600);
  await p.screenshot({ path: join(SHOTS, '05-telefon-papierkorb.png') });

  const width = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check(`Telefon: nicht breiter als das Fenster (${width})`, width[0] === width[1]);
} finally {
  await a.context.close();
  await wk.close();
  await cr.close();
}

check(`keine Fehler in der Konsole${errors.length ? `: ${errors.join(' / ')}` : ''}`, errors.length === 0);
if (failures.length) {
  console.log(`\n${failures.length} Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}

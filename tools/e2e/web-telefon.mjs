/**
 * Prüft die Telefon-Oberfläche der Webseite in der Engine des iPhones (WebKit, iPhone-Maße,
 * Touch): Start ohne Tresor, Beitritt mit Kopplungscode über die Einrichtung, Raster, Gruppenblatt,
 * langes Drücken, Suche, Mehr.
 * Bilder landen in .test-daten/bilder/telefon.
 *
 * Aufruf: FAVGRID_WEB=http://127.0.0.1:41030 node tools/e2e/web-telefon.mjs
 * (Server mit Testtresor, siehe web-tresor.mjs)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { TEST_DIR } from './browser.mjs';
import { joinWeb } from './web-tresor.mjs';

const WEB = process.env.FAVGRID_WEB ?? 'http://127.0.0.1:41030';
const SHOTS = join(TEST_DIR, 'bilder', 'telefon');
mkdirSync(SHOTS, { recursive: true });

// Vorhandene WebKit-Fassung nehmen, falls die zum Paket passende fehlt.
const executablePath = process.env.FAVGRID_WEBKIT || undefined;
const browser = await webkit.launch({ executablePath });
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => (m.type() === 'error' || m.text().includes('[FavGrid]')) && errors.push(m.text()));
// Blätter fahren ein; erst danach ablichten.
const shot = async (name) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const step = (text) => console.log(`- ${text}`);

try {
  await page.goto(WEB);
  await page.waitForSelector('[data-tab="more"]');
  step('Start ohne Tresor: Oberfläche sofort da');
  await shot('00-ohne-tresor');
  await joinWeb(page, 'iPhone · Prüfung', { phone: true });
  await page.locator('[data-tab="start"]').click();
  await page.waitForSelector('.frame .tile', { timeout: 60000 });
  step(`Beitritt, ${await page.locator('.frame .tile').count()} Kacheln gezeichnet`);
  // Große Gruppen laden beim Rollen nach.
  const before = await page.locator('.grid .tile').count();
  await page.locator('.scroller').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.waitForTimeout(500);
  step(`Nachladen beim Rollen: ${before} -> ${await page.locator('.grid .tile').count()}`);
  await page.locator('.scroller').evaluate((el) => (el.scrollTop = 0));
  await shot('01-start');

  const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  if (width[0] !== width[1]) throw new Error(`Seite breiter als Fenster: ${width}`);

  await page.locator('[aria-label="Alle Gruppen"]').tap();
  await page.waitForSelector('.sheet');
  await shot('02-gruppen');
  await page.locator('.sheet button.row').nth(1).tap();
  await page.waitForSelector('.sheet', { state: 'detached' });
  step('Gruppe über das Blatt gewechselt');

  const tile = page.locator('.grid .tile').nth(1);
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForSelector('.sheet .quick');
  if (page.url() !== `${WEB}/`) throw new Error(`Langes Drücken hat geöffnet: ${page.url()}`);
  await shot('03-langes-druecken');
  step(`Langes Drücken, Teilen ${(await page.locator('.quick button', { hasText: 'Teilen' }).count()) ? 'da' : 'fehlt'}`);
  await page.locator('.quick button', { hasText: 'Bearbeiten' }).tap();
  await page.waitForSelector('#mobile-favorite-form');
  await shot('04-bearbeiten');
  await page.locator('.page header .link', { hasText: 'Abbrechen' }).tap();
  step('Bearbeiten geöffnet und abgebrochen');

  // Favoriten öffnen am Telefon immer außerhalb der App (target="_blank"); die App bleibt stehen.
  const appUrl = page.url();
  const [outside] = await Promise.all([
    page.context().waitForEvent('page', { timeout: 10000 }),
    page.locator('.grid .tile').nth(2).tap()
  ]);
  const external = (await page.locator('.grid .tile').nth(2).getAttribute('target')) === '_blank' && page.url() === appUrl;
  await outside.close();
  if (!external) throw new Error('Favorit öffnete nicht außerhalb der App');
  step('Kachel öffnet außerhalb der App, die App bleibt stehen');

  await page.locator('.search input').fill('git');
  await page.waitForSelector('.frame a.row');
  await shot('05-suche');
  step(`Suche: ${await page.locator('.frame a.row').count()} Zeilen`);
  await page.locator('.search .clear').tap();

  await page.locator('[data-tab="more"]').tap();
  await page.waitForSelector('[data-action="sync-now"]');
  await shot('06-mehr');
  const themes = [];
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-action="theme"]').tap();
    themes.push(await page.locator('[data-action="theme"]').getAttribute('data-theme'));
  }
  if (new Set(themes).size !== 3) throw new Error(`Darstellungsknopf wechselt nicht durch alle drei: ${themes.join(', ')}`);
  await shot('07-darstellung');
  step(`Mehr und Darstellung (${themes.join(', ')})`);

  if (errors.length) throw new Error(`Fehler auf der Seite:\n${errors.join('\n')}`);
  console.log('Telefon in WebKit: in Ordnung');
} catch (error) {
  await shot('fehler').catch(() => undefined);
  console.log(`Seite: ${(await page.locator('body').innerText().catch(() => '')).slice(0, 400)}`);
  console.log(`Meldungen:\n${errors.join('\n')}`);
  throw error;
} finally {
  await browser.close();
}

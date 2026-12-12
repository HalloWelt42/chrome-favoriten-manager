/**
 * Jede Telefonansicht so, wie sie als App vom Home-Bildschirm auf dem iPhone steht (HELF-479/482):
 * Bildschirm 390 x 844 mit der Statusleiste "default": die App beginnt unter der 47 pt hohen Statusleiste (der Schirm
 * der App ist 390 x 797), die Home-Leiste unten (34 pt) liegt über der App. WebKit kennt diese Ränder nicht; die Prüfung
 * setzt sie deshalb in das ausgelieferte CSS ein (env(safe-area-inset-*)). Der sichere Rand oben bleibt dort trotzdem
 * gemeldet (so verhält sich das iPhone), die App darf ihn nicht noch einmal aufschlagen (Nutzer 12.12.2026).
 *
 * Gemessen je Ansicht:
 * - kein Bedienelement liegt unter der Statusleiste (dort fängt iOS jede Berührung ab),
 * - nichts ist breiter als der Bildschirm,
 * - Eingabefelder haben mindestens 16 px Schrift (sonst zoomt iOS beim Tippen),
 * - Knöpfe sind mindestens 32 pt hoch.
 * Dazu ein Bild je Ansicht unter .test-daten/bilder/ansichten.
 *
 * Braucht den Prüfserver (FAVGRID_WEB, Vorgabe http://127.0.0.1:41030) mit Prüftresor.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { TEST_DIR } from './browser.mjs';
import { joinWeb } from './web-tresor.mjs';

const WEB = process.env.FAVGRID_WEB ?? 'http://127.0.0.1:41030';
const SHOTS = join(TEST_DIR, 'bilder', 'ansichten');
mkdirSync(SHOTS, { recursive: true });
const INSET = { top: 47, bottom: 34, left: 0, right: 0 };
/** Statusleiste "default": die App liegt unter ihr, nichts von der App darunter. */
const STATUSLEISTE = 47;

const browser = await webkit.launch({ executablePath: process.env.FAVGRID_WEBKIT || undefined });
const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 - STATUSLEISTE } });
// Home-Bildschirm-App: die sicheren Ränder des iPhones in jedes ausgelieferte CSS einsetzen.
await context.route('**/*.css', async (route) => {
  const response = await route.fetch();
  let css = await response.text();
  for (const [side, px] of Object.entries(INSET)) css = css.replaceAll(`env(safe-area-inset-${side})`, `${px}px`);
  await route.fulfill({ response, body: css });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const problems = [];

async function inspect(name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  const found = await page.evaluate((top) => {
    const out = [];
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight;
    };
    const label = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 30);
    for (const el of document.querySelectorAll('button, a, input, select, textarea, [role="tab"], [role="switch"]')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.top < top) out.push(`unter der Statusleiste: "${label(el)}" (oben ${Math.round(r.top)})`);
      // Reiterbänder rollen absichtlich seitlich; nur was außerhalb eines Rollbands hinausragt, zählt.
      const inScroller = (() => {
        for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
        return false;
      })();
      if (r.right > innerWidth + 1 && !inScroller) out.push(`ragt rechts hinaus: "${label(el)}" (${Math.round(r.right)} > ${innerWidth})`);
      if (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, select') && parseFloat(getComputedStyle(el).fontSize) < 16)
        out.push(`Feld zoomt beim Tippen: "${label(el)}" (${getComputedStyle(el).fontSize})`);
      if (el.matches('button') && r.height < 32) out.push(`Knopf zu klein: "${label(el)}" (${Math.round(r.height)} hoch)`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`Seite breiter als der Bildschirm (${document.documentElement.scrollWidth})`);
    return out;
  }, 0);
  console.log(`${found.length ? '✗' : '✓'} ${name}${found.length ? `\n    ${found.join('\n    ')}` : ''}`);
  problems.push(...found.map((f) => `${name}: ${f}`));
}

try {
  await page.goto(WEB);
  await page.waitForSelector('[data-tab="more"]');
  await joinWeb(page, 'iPhone · Ansichten', { phone: true });
  await page.locator('[data-tab="start"]').tap();
  await page.waitForSelector('.frame .tile');
  await inspect('01-start');
  // Rahmen: Fußleiste 56 pt ganz unten, Gruppenmenü neben der Suche und fest beim Rollen.
  const before = await page.evaluate(() => {
    const fuss = document.querySelector('[data-rahmen="fuss"]').getBoundingClientRect();
    const menu = document.querySelector('[data-action="groups"]').getBoundingClientRect();
    const search = document.querySelector('.search').getBoundingClientRect();
    return { fussH: Math.round(fuss.height), fussUnten: Math.round(innerHeight - fuss.bottom), menuTop: menu.top, nebenSuche: Math.abs(menu.top - search.top) < 2 && menu.right <= search.left };
  });
  await page.locator('[data-rahmen="inhalt"] .frame, [data-rahmen="inhalt"]').first().evaluate((el) => {
    const scroller = [el, ...el.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    if (scroller) scroller.scrollTop = 400;
  });
  await page.waitForTimeout(200);
  const menuTopAfter = await page.evaluate(() => document.querySelector('[data-action="groups"]').getBoundingClientRect().top);
  const rahmen = [];
  if (before.fussH !== 56) rahmen.push(`Fußleiste ${before.fussH} hoch statt 56`);
  if (before.fussUnten !== 0) rahmen.push(`Fußleiste ${before.fussUnten} über dem unteren Rand`);
  if (!before.nebenSuche) rahmen.push('Gruppenmenü steht nicht links neben der Suche');
  if (Math.abs(menuTopAfter - before.menuTop) > 1) rahmen.push('Gruppenmenü rollt mit');
  console.log(`${rahmen.length ? '✗' : '✓'} Rahmen: Fußleiste ${before.fussH} pt unten bündig, Gruppenmenü neben der Suche und fest${rahmen.length ? `\n    ${rahmen.join('\n    ')}` : ''}`);
  problems.push(...rahmen);
  await page.locator('[data-tab="library"]').tap();
  await inspect('02-bibliothek');
  await page.locator('[data-tab="more"]').tap();
  await page.waitForSelector('button.row');
  await inspect('03-mehr');
  // Jede Unterseite von Mehr, die eine eigene Seite öffnet (Pfeil rechts).
  const rows = await page.locator('.scroller button.row:has(.fa-chevron-right)').allInnerTexts();
  let n = 4;
  for (const text of rows) {
    const label = text.split('\n')[0].trim();
    if (!(await page.locator('.scroller button.row').count())) await page.locator('[data-tab="more"]').tap();
    await page.locator('.scroller button.row', { hasText: label }).first().tap();
    await page.waitForTimeout(300);
    const slug = label.toLowerCase().replace(/[^a-zäöüß0-9]+/g, '-');
    await inspect(`${String(n++).padStart(2, '0')}-${slug}`);
    // Zurück: Unterseite über den Zurück-Knopf, Dialoge über Schließen.
    if (await page.locator('[data-action="back"]').count()) await page.locator('[data-action="back"]').tap();
    else while (await page.locator('.backdrop').count()) await page.keyboard.press('Escape');
    if (!(await page.locator('.scroller button.row').count())) await page.locator('[data-tab="more"]').tap();
    await page.waitForSelector('.scroller button.row');
  }
} catch (error) {
  await page.screenshot({ path: join(SHOTS, 'fehler.png') }).catch(() => undefined);
  problems.push(String(error).split('\n')[0]);
} finally {
  await browser.close();
}
if (errors.length) problems.push(...errors);
console.log(problems.length ? `${problems.length} Befunde` : 'Telefonansichten: in Ordnung');
process.exit(problems.length ? 1 : 0);

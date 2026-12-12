/**
 * Neue Fassung der Webseite (HELF-487): Nach dem Start liefert der Server eine index.html mit anderem Hauptskript.
 * Erwartet: kein Neuladen mitten in der Arbeit, Band "Neue Fassung" mit Jetzt neu laden; der Knopf lädt neu.
 * Der Prüflauf simuliert das Ausrollen, indem er spätere Abrufe von "/" mit geändertem Skriptnamen beantwortet.
 */
import { devices, webkit } from 'playwright-core';

const WEB = process.env.FAVGRID_WEB ?? 'http://127.0.0.1:41030';
const browser = await webkit.launch({ executablePath: process.env.FAVGRID_WEBKIT || undefined });
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const failures = [];
const check = (text, ok) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures.push(text);
};
let ausgerollt = false;
await page.route(`${WEB}/`, async (route) => {
  const response = await route.fetch();
  let html = await response.text();
  if (ausgerollt) html = html.replace(/assets\/index-[^"]+\.js/, 'assets/index-NEUEFASSUNG.js');
  await route.fulfill({ response, body: html });
});
try {
  await page.goto(WEB);
  await page.waitForSelector('[data-tab="more"]');
  await page.waitForTimeout(11_000); // Startzeit vorbei: ab jetzt nie mehr ungefragt neu laden
  ausgerollt = true;
  let loads = 0;
  page.on('load', () => (loads += 1));
  // Rückkehr in die App simulieren: die Seite fragt beim Sichtbarwerden nach der Fassung.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('.band', { timeout: 10_000 }).catch(() => null);
  check(`Band "Neue Fassung" erscheint (${(await page.locator('.band').innerText().catch(() => '')).trim()})`, (await page.locator('.band').count()) === 1);
  check('kein Neuladen mitten in der Arbeit', loads === 0);
  ausgerollt = false;
  await page.locator('.band button').tap();
  await page.waitForEvent('load', { timeout: 10_000 }).catch(() => null);
  await page.waitForSelector('[data-tab="more"]');
  check('Jetzt neu laden lädt die Seite', loads >= 1);
} finally {
  await browser.close();
}
console.log(failures.length ? `${failures.length} Prüfungen fehlgeschlagen` : 'Neue Fassung: in Ordnung');
process.exit(failures.length ? 1 : 0);

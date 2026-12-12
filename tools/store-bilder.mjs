/**
 * Bilder für den Store-Eintrag (1280 x 800) aus dem Beispielbestand store-eintrag/beispiel.json.
 * Der Bestand enthält nur eigene öffentliche Seiten, keine echten Nutzerdaten.
 *
 * Braucht den Prüfbau: npx vite build --mode e2e
 * Aufruf: node tools/store-bilder.mjs  ->  store-eintrag/bilder/*.png
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, seedLegacy, TEST_DIR } from './e2e/browser.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'store-eintrag', 'bilder');
mkdirSync(OUT, { recursive: true });
const beispiel = JSON.parse(readFileSync(join(ROOT, 'store-eintrag', 'beispiel.json'), 'utf8'));
delete beispiel._hinweis;

const { context, worker, url } = await launch({ dist: join(TEST_DIR, 'dist-e2e') });
try {
  // Der Hintergrund legt beim Start selbst eine neue Sammlung an; erst danach den Bestand setzen, sonst überschreibt er ihn.
  await worker.evaluate(async () => {
    for (let i = 0; i < 50 && !(await chrome.storage.local.get('library')).library; i++) await new Promise((r) => setTimeout(r, 100));
  });
  await seedLegacy(worker, beispiel);
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url('newtab/index.html'));
  await page.waitForSelector('.tile');
  await page.locator('.hint-bar button', { hasText: 'Nicht jetzt' }).click().catch(() => undefined);
  await page.locator('.sidebar .entry.group', { hasText: 'Favoriten' }).click();
  // Symbole laden lassen, Mauszeiger aus dem Bild.
  await page.waitForTimeout(1200);
  await page.mouse.move(1279, 799);
  const shot = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    console.log(`✓ ${name}`);
  };

  await shot('01-start-dunkel');

  await page.locator('.sidebar .entry.group', { hasText: 'Lesen' }).click();
  await page.locator('[data-action="theme"]').click();
  await shot('02-lesen-hell');
  await page.locator('[data-action="theme"]').click();
  await page.locator('.sidebar .entry.group', { hasText: 'Favoriten' }).click();

  await page.locator('[data-action="settings"]').click();
  await page.waitForSelector('aside.panel');
  await shot('03-einstellungen');
  await page.locator('aside.panel .tabs button', { hasText: 'Sync' }).click();
  await shot('04-sync');
  await page.locator('aside.panel .close').click();

  await page.locator('.tile', { hasText: 'RadioHub' }).click({ button: 'right' });
  await shot('05-kontextmenue');
  await page.keyboard.press('Escape');
} finally {
  await context.close();
}

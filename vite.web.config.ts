/**
 * Build der Webseite: dieselbe Oberfläche wie im Browser, ausgeliefert vom Sync-Server
 * (server/, FAVGRID_WEB). Die Plattform wechselt über __WEB__ (siehe src/platform).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
// Statusleiste und Ränder am Telefon: die Regel des Rahmens aus dem Appkern (lib/rahmen-vorab.ts).
import { rahmenVorab } from './node_modules/appkern-oberflaeche/oberflaeche/lib/rahmen-vorab';

const version = JSON.parse(readFileSync(resolve(__dirname, 'version.json'), 'utf8')) as { voll: string };

/** Symbole nur der Webseite (tools/symbole.py); sie liegen im Wurzelverzeichnis. */
const WEB_ICONS = resolve(__dirname, 'src/web/icons');

/**
 * Symbol als data:-Adresse: Über HTTPS mit dem Zertifikat der Hausstelle holt das iPhone ein verlinktes Symbol für den
 * Home-Bildschirm nicht und zeigt nur den Anfangsbuchstaben; eingebettet braucht es keinen Abruf. Gilt für das
 * apple-touch-icon und die Manifest-Symbole "any"; die Dateien bleiben zusätzlich im Wurzelverzeichnis.
 */
function embedded(file: string): string {
  return `data:image/png;base64,${readFileSync(resolve(WEB_ICONS, file)).toString('base64')}`;
}

/** Manifest für "Zum Home-Bildschirm": eigenes Fenster ohne Adressleiste, Icon von FavGrid. */
function webManifest(): Plugin {
  return {
    name: 'favgrid-web-manifest',
    transformIndexHtml(html) {
      const next = html.replace(/(<link rel="apple-touch-icon" href=")\/([^"]+\.png)(")/, (_, a: string, file: string, z: string) => `${a}${embedded(file)}${z}`);
      if (next === html) throw new Error('apple-touch-icon in index.html nicht gefunden');
      return next;
    },
    generateBundle() {
      for (const file of readdirSync(WEB_ICONS)) {
        this.emitFile({ type: 'asset', fileName: file, source: readFileSync(resolve(WEB_ICONS, file)) });
      }
      const manifest = {
        name: 'FavGrid',
        short_name: 'FavGrid',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0e0f14',
        theme_color: '#0e0f14',
        icons: [
          { src: embedded('icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: embedded('icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      };
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) });
    }
  };
}

/**
 * Rahmen des Appkerns (Hausregel, wie Kinosaal und RadioHub): direkt hinter dem Viewport-Tag, das es anpasst. In Safari
 * selbst nimmt es viewport-fit=cover heraus; nur die Web-App vom Home-Bildschirm zeichnet bis unter Statusleiste und
 * Home-Balken, sonst lägen Kopf und Fußleiste in den Zonen, die Berührungen abfangen. Als eigene Datei, die vor dem
 * ersten Zeichnen lädt: die Inhaltsrichtlinie des Servers lässt keine eingebetteten Skripte zu.
 */
const RAHMEN_DATEI = 'rahmen-vorab.js';

function rahmen(): Plugin {
  return {
    name: 'favgrid-rahmen-vorab',
    transformIndexHtml(html) {
      const next = html.replace(/(<meta name="viewport"[^>]*>)/, `$1\n    <script src="/${RAHMEN_DATEI}"></script>`);
      if (next === html) throw new Error('Viewport-Tag in index.html nicht gefunden');
      return next;
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: RAHMEN_DATEI, source: `(${rahmenVorab.toString()})();\n` });
    }
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/web'),
  publicDir: resolve(__dirname, 'public'),
  base: '/',
  plugins: [svelte(), rahmen(), webManifest()],
  define: {
    __DEV_BUILD__: 'false',
    __WEB__: 'true',
    __APP_VERSION__: JSON.stringify(version.voll)
  },
  build: {
    outDir: resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    // Safari auf dem iPhone ab iOS 16 (Web Locks, CompressionStream ab 16.4).
    target: ['safari16', 'chrome120'],
    minify: true,
    chunkSizeWarningLimit: 1500
  }
});

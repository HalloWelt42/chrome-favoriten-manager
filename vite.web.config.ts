/**
 * Build der Webseite: dieselbe Oberfläche wie im Browser, ausgeliefert vom Sync-Server
 * (server/, FAVGRID_WEB). Die Plattform wechselt über __WEB__ (siehe src/platform).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';

const version = JSON.parse(readFileSync(resolve(__dirname, 'version.json'), 'utf8')) as { voll: string };

/** Symbole nur der Webseite (tools/symbole.py); sie liegen im Wurzelverzeichnis. */
const WEB_ICONS = resolve(__dirname, 'src/web/icons');

/** Manifest für "Zum Home-Bildschirm": eigenes Fenster ohne Adressleiste, Icon von FavGrid. */
function webManifest(): Plugin {
  return {
    name: 'favgrid-web-manifest',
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
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      };
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) });
    }
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/web'),
  publicDir: resolve(__dirname, 'public'),
  base: '/',
  plugins: [svelte(), webManifest()],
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

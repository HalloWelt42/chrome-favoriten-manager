/**
 * Die Oberfläche als Webseite im Sync-Dienst: Speicher in IndexedDB, Tabs über window.open.
 * Fremde Seiten nach Icons fragen geht hier nicht (andere Herkunft); Icons kommen über den Sync.
 */
import { indexedDbStore } from '../data/idbKeyValue';
import type { Platform } from './types';


export const webPlatform: Platform = {
  kind: 'web',
  kv: indexedDbStore('favgrid-web'),
  appVersion: () => __APP_VERSION__,
  openInNewTab(url) {
    window.open(url, '_blank', 'noopener');
  },
  backgroundTabs: false,
  webSearch: null,
  siteAccess: null,
  // Die Seite spricht nur mit dem Server, der sie ausliefert (gleiche Herkunft).
  syncAccess: { has: async () => true, request: async () => true },
  syncServer: typeof location !== 'undefined' ? location.origin : null,
  donate: null
};

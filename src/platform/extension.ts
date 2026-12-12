/** Die Oberfläche als Erweiterung: chrome.storage, Tabs, Berechtigungen, Suche des Browsers. */
import { chromeLocalStore } from '../data/keyValue';
import type { Platform, SiteAccess } from './types';

const SITE_ORIGINS = ['http://*/*', 'https://*/*'];

/** Muster der Host-Berechtigung für eine Sync-Adresse. */
export function originPattern(url: string): string {
  return `${new URL(url).origin}/*`;
}

const siteAccess: SiteAccess = {
  async has() {
    try {
      return await chrome.permissions.contains({ origins: SITE_ORIGINS });
    } catch {
      return false;
    }
  },
  async request() {
    try {
      return await chrome.permissions.request({ origins: SITE_ORIGINS });
    } catch {
      return false;
    }
  },
  async revoke() {
    try {
      await chrome.permissions.remove({ origins: SITE_ORIGINS });
    } catch {
      // Bei fest erteiltem Zugriff (Testbuild) nicht entziehbar.
    }
  },
  onChange(listener) {
    const handler = (): void => void siteAccess.has().then(listener);
    chrome.permissions.onAdded.addListener(handler);
    chrome.permissions.onRemoved.addListener(handler);
    return () => {
      chrome.permissions.onAdded.removeListener(handler);
      chrome.permissions.onRemoved.removeListener(handler);
    };
  }
};

export const extensionPlatform: Platform = {
  kind: 'extension',
  kv: chromeLocalStore,
  appVersion() {
    const manifest = chrome.runtime.getManifest();
    return manifest.version_name ?? manifest.version;
  },
  openInNewTab(url, active) {
    void chrome.tabs.create({ url, active });
  },
  backgroundTabs: true,
  webSearch: (text) => void chrome.search.query({ text, disposition: 'CURRENT_TAB' }),
  siteAccess,
  syncAccess: {
    has: (url) => chrome.permissions.contains({ origins: [originPattern(url)] }),
    request: (url) => chrome.permissions.request({ origins: [originPattern(url)] })
  },
  syncServer: null,
  donate: () => void chrome.tabs.create({ url: chrome.runtime.getURL('donate/index.html') })
};

/**
 * Nur im Entwicklungsbuild: lädt die Seite neu, sobald ein neuer Build fertig ist.
 * Liest dazu die Datei build-stamp.json, die der Build bei jedem Durchlauf neu schreibt.
 * Nennt sie eine andere Fassung als das geladene Manifest, ist die Erweiterung selbst veraltet
 * (Service Worker und Manifest bleiben sonst bis zum Neuladen alt); dann lädt sie sich ganz neu.
 */
declare const __DEV_BUILD__: boolean;

const INTERVAL_MS = 1000;

interface BuildStamp {
  stamp: number;
  version: string;
}

async function readStamp(): Promise<BuildStamp | null> {
  try {
    const response = await fetch(chrome.runtime.getURL('build-stamp.json'), { cache: 'no-store' });
    return (await response.json()) as BuildStamp;
  } catch {
    // Während des Schreibens kann die Datei kurz fehlen.
    return null;
  }
}

export function startDevReload(): void {
  if (!__DEV_BUILD__) return;
  const loaded = chrome.runtime.getManifest().version_name;
  let known: number | null = null;
  const check = async (): Promise<void> => {
    const build = await readStamp();
    if (!build) return;
    if (build.version !== loaded) chrome.runtime.reload();
    else if (known === null) known = build.stamp;
    else if (build.stamp !== known) location.reload();
  };
  void check();
  setInterval(() => void check(), INTERVAL_MS);
}

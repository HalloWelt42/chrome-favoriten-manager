/** Verdrahtung der Dienste für alle Teile der Erweiterung (Seiten und Service Worker). */
import { assetStore } from '../data/assets';
import { chromeLocalStore } from '../data/keyValue';
import { idbSnapshotService, LibraryRepository } from '../data/repository';
import { t } from '../i18n';
import { SyncService } from '../sync/service';

export const repository = new LibraryRepository({
  kv: chromeLocalStore,
  assets: assetStore,
  snapshots: idbSnapshotService,
  defaultGroupName: () => t('defaultGroupName')
});

export { assetStore };

/** Sync dieses Geräts; die Adresse braucht die Host-Berechtigung (optional, zur Laufzeit erfragt). */
export const sync = new SyncService({
  kv: chromeLocalStore,
  assets: assetStore,
  library: { read: () => repository.readWithSync(), merge: (fn, options) => repository.mergeRemote(fn, options) },
  hasAccess: (url) => chrome.permissions.contains({ origins: [syncOrigin(url)] })
});

/** Muster der Host-Berechtigung für eine Sync-Adresse. */
export function syncOrigin(url: string): string {
  return `${new URL(url).origin}/*`;
}

export function appVersion(): string {
  const manifest = chrome.runtime.getManifest();
  return manifest.version_name ?? manifest.version;
}

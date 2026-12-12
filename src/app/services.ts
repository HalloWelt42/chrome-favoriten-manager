/** Verdrahtung der Dienste für alle Teile der Oberfläche (Erweiterung mit Service Worker, Webseite). */
import { assetStore } from '../data/assets';
import { idbSnapshotService, LibraryRepository } from '../data/repository';
import { addStarterFavorites } from '../domain/starter';
import { t } from '../i18n';
import { platform } from '../platform';
import { SyncService } from '../sync/service';

export const repository = new LibraryRepository({
  kv: platform.kv,
  assets: assetStore,
  snapshots: idbSnapshotService,
  defaultGroupName: () => t('defaultGroupName'),
  seedNew: addStarterFavorites
});

export { assetStore };

/** Sync dieses Geräts; die Plattform sagt, ob die Adresse des Servers erreichbar sein darf. */
export const sync = new SyncService({
  kv: platform.kv,
  assets: assetStore,
  library: { read: () => repository.readWithSync(), merge: (fn, options) => repository.mergeRemote(fn, options) },
  hasAccess: (url) => platform.syncAccess.has(url)
});

export function appVersion(): string {
  return platform.appVersion();
}

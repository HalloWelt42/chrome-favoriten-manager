/**
 * Service Worker: Kontextmenü, Tastenkürzel, tägliche Wartung und die Abrufe fremder Seiten
 * für die Icon-Suche (siehe icons/net.ts). Er übernimmt außerdem gleich nach Installation
 * oder Update die Altdaten, damit kein Tab darauf warten muss.
 */
import { addFavoriteIfNew } from '../app/commands';
import { seedDevStorage } from '../app/devSeed';
import { assetStore, repository, sync } from '../app/services';
import { SYNC_KEY } from '../data/repository';
import { SYNC_CONNECTION_KEY } from '../sync/service';
import { collectGarbage } from '../data/maintenance';
import { defaultGroup } from '../domain/library';
import { isWebUrl } from '../domain/urls';
import { favoriteName } from '../domain/views';
import { t } from '../i18n';
import { serveRemoteFetches } from '../icons/net';

const MENU_ID = 'add-to-favgrid';
const MAINTENANCE_ALARM = 'maintenance';
const MAINTENANCE_PERIOD_MIN = 24 * 60;
const SYNC_ALARM = 'sync';
const SYNC_PERIOD_MIN = 5;
/** Nach einer lokalen Änderung kurz warten, damit eine Folge von Änderungen ein Block wird. */
const SYNC_DEBOUNCE_MS = 4000;

async function setup(): Promise<void> {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_ID, title: t('addToFavGrid'), contexts: ['page', 'link'] });
  await chrome.alarms.clear(MAINTENANCE_ALARM);
  await chrome.alarms.create(MAINTENANCE_ALARM, { delayInMinutes: 5, periodInMinutes: MAINTENANCE_PERIOD_MIN });
  await chrome.alarms.create(SYNC_ALARM, { delayInMinutes: 0.1, periodInMinutes: SYNC_PERIOD_MIN });
  try {
    await seedDevStorage();
    await repository.load();
  } catch (error) {
    console.warn('[FavGrid] Laden beim Start fehlgeschlagen', error);
  }
}

serveRemoteFetches();

chrome.runtime.onInstalled.addListener(() => void setup());
chrome.runtime.onStartup.addListener(() => void setup());

function notify(message: string): void {
  chrome.notifications.create({ type: 'basic', iconUrl: 'assets/icons/icon-48.png', title: 'FavGrid', message });
}

async function addPage(url: string | undefined, title: string | undefined): Promise<void> {
  if (!url || !isWebUrl(url)) {
    notify(t('popupCannotAdd'));
    return;
  }
  const library = await repository.load();
  const last = library.settings.startup.lastGroupId;
  const group = library.groups.find((g) => g.id === last) ?? defaultGroup(library);
  const result = await addFavoriteIfNew({ url, alias: title ?? '', groupId: group.id });
  if (result.added) notify(t('notifyAdded', favoriteName(result.added), group.name));
  else if (result.existing) notify(t('notifyExists', favoriteName(result.existing)));
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const url = info.linkUrl ?? info.pageUrl;
  const title = info.linkUrl ? (info.selectionText ?? '') : tab?.title;
  void addPage(url, title);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'add-current-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await addPage(tab?.url, tab?.title);
});

// Sync: regelmäßig, nach lokalen Änderungen (Sync-Zustand geändert) und gleich nach dem Einrichten.
let syncTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSync(delay = SYNC_DEBOUNCE_MS): void {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void sync.run(), delay);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[SYNC_KEY]) scheduleSync();
  if (changes[SYNC_CONNECTION_KEY]?.newValue) scheduleSync(0);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SYNC_ALARM) {
    await sync.run();
    return;
  }
  if (alarm.name !== MAINTENANCE_ALARM) return;
  try {
    const removed = await collectGarbage(repository, assetStore);
    if (removed > 0) console.log(`[FavGrid] ${removed} ungenutzte Bilder entfernt`);
  } catch (error) {
    console.warn('[FavGrid] Wartung fehlgeschlagen', error);
  }
});

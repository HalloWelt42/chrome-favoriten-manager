/**
 * Zustand der Neuer-Tab-Seite: die Bibliothek (live aus dem Speicher), Auswahl, Seite,
 * Suche und offene Fenster. Änderungen an Daten laufen immer über app/commands.
 */
import * as commands from '../app/commands';
import { AutoIconQueue } from '../app/autoIcons';
import { repository } from '../app/services';
import { applySettingsPatch, type SettingsPatch } from '../domain/settingsPatch';
import { countByGroup, defaultGroup, favoritesOfGroup, sortedGroups } from '../domain/library';
import { cleanupSummary, type CleanupSummary } from '../domain/cleanup';
import type { LibraryFilter } from '../domain/libraryList';
import { smartCounts, smartFavorites, type SmartView } from '../domain/smartViews';
import type { Favorite, Group, Library, Settings, TrashEntry } from '../domain/types';
import { paginate, searchFavorites, sortFavorites, type SearchHit } from '../domain/views';
import { t } from '../i18n';
import { hasSiteAccess, onSiteAccessChange, siteAccessAvailable } from '../icons/permissions';
import { toasts } from '../ui/toasts.svelte';
import { platform } from '../platform';

export type Dialog =
  | { kind: 'favorite'; favoriteId: string | null; groupId: string; focusIcons?: boolean; /** Platz für einen neuen Favoriten in der Gruppe */ index?: number }
  | { kind: 'group'; groupId: string | null }
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; danger: boolean; onConfirm: () => void | Promise<void> }
  | { kind: 'info'; favoriteId: string }
  | { kind: 'trash' }
  | { kind: 'snapshots' }
  | { kind: 'duplicates' }
  | { kind: 'moveOrigins' }
  | { kind: 'shortNames' }
  | { kind: 'split'; groupId: string }
  | { kind: 'syncSetup' }
  | { kind: 'syncReview' };

/** Abschnitte der Einstellungen. */
export type SettingsSection = 'appearance' | 'grid' | 'labels' | 'behavior' | 'icons' | 'sync' | 'data' | 'about';

/** Was die Hauptfläche zeigt: eine Gruppe oder eine automatische Gruppe. */
export type View = { kind: 'group'; groupId: string } | { kind: 'smart'; smart: SmartView } | { kind: 'library' } | { kind: 'cleanup' };

const SETTINGS_COMMIT_DELAY_MS = 350;

export class NewtabState {
  library = $state<Library | null>(null);
  view = $state<View>({ kind: 'group', groupId: '' });
  page = $state(0);
  /** Text im Suchfeld; das Raster filtert nur bei Live-Suche danach. */
  searchText = $state('');
  dialog = $state<Dialog | null>(null);
  settingsOpen = $state(false);
  settingsSection = $state<SettingsSection>('appearance');
  siteAccess = $state(false);
  autoIconPending = $state(0);
  systemDark = $state(matchMedia('(prefers-color-scheme: dark)').matches);

  readonly autoIcons = new AutoIconQueue(() => ({ allowServices: this.settings.icons.useExternalServices }));
  private pendingSettings: SettingsPatch = {};
  private settingsTimer: ReturnType<typeof setTimeout> | null = null;

  settings = $derived(this.library!.settings);
  groups = $derived(this.library ? sortedGroups(this.library) : []);
  counts = $derived(this.library ? countByGroup(this.library) : new Map<string, number>());
  smartCounts = $derived(this.library ? smartCounts(this.library) : { frequent: 0, recent: 0, home: 0, inbox: 0 });
  /** Die gezeigte Gruppe; leer, solange eine automatische Gruppe gezeigt wird. */
  currentGroup = $derived(
    this.view.kind === 'group' ? (this.groups.find((g) => g.id === (this.view as { groupId: string }).groupId) ?? this.groups[0]) : undefined
  );
  theme = $derived<'dark' | 'light'>(
    this.settings.theme === 'system' ? (this.systemDark ? 'dark' : 'light') : this.settings.theme
  );
  perPage = $derived(this.settings.grid.columns * this.settings.grid.rows);
  /** Suchtext fürs Raster; die Bibliothek filtert selbst danach. */
  query = $derived(this.library && this.settings.search.instantSearch && this.view.kind !== 'library' ? this.searchText : '');
  searching = $derived(this.query.trim().length > 0);
  searchHits = $derived<SearchHit[]>(this.library && this.searching ? searchFavorites(this.library, this.query) : []);
  /** Favoriten der gezeigten Gruppe oder automatischen Gruppe. */
  groupFavorites = $derived.by<Favorite[]>(() => {
    if (!this.library) return [];
    if (this.view.kind === 'smart') return smartFavorites(this.library, this.view.smart);
    return this.currentGroup ? sortFavorites(favoritesOfGroup(this.library, this.currentGroup.id), this.settings.view.sort) : [];
  });
  /**
   * Echte Gruppe ohne Suche: nur dann steht die Hinzufügen-Kachel auf jeder Seite und die
   * Reihenfolge lässt sich (bei manueller Sortierung) ändern.
   */
  arrangeable = $derived(!this.searching && this.view.kind === 'group');
  /** Zeigt die Hauptfläche das Raster (Gruppe oder automatische Gruppe)? */
  showsGrid = $derived(this.view.kind === 'group' || this.view.kind === 'smart' || (this.view.kind === 'cleanup' && this.searching));
  /** Filter der Bibliothek; bleibt beim Wechsel der Ansicht erhalten. */
  libraryFilter = $state<LibraryFilter>('all');
  private shownGroupId: string | null = null;
  cleanup = $derived<CleanupSummary | null>(this.library ? cleanupSummary(this.library, siteAccessAvailable) : null);
  /** Was das Raster zeigt: Suchtreffer oder die aktuelle Ansicht. */
  visibleList = $derived<Favorite[]>(this.searching ? this.searchHits.map((h) => h.favorite) : this.groupFavorites);
  pageSlice = $derived(paginate(this.visibleList, this.page, this.perPage, this.arrangeable));
  /** Schlüssel der gezeigten Ansicht, für Übergänge beim Wechsel. */
  viewKey = $derived(
    this.view.kind === 'group' ? `g:${this.currentGroup?.id ?? ''}` : this.view.kind === 'smart' ? `s:${this.view.smart}` : this.view.kind
  );
  trashCount = $derived(this.library?.trash.length ?? 0);

  private loading: Promise<void> | null = null;
  private initialized = false;

  /** Nur lesen und mitlaufen (etwa für die Seite "Unterstützen"); einmal je Seite. */
  load(): Promise<void> {
    this.loading ??= (async () => {
      repository.subscribe((next) => {
        // Noch nicht gespeicherte Regler-Werte nicht von älteren Ständen überschreiben lassen.
        if (Object.keys(this.pendingSettings).length > 0) applySettingsPatch(next.settings, this.pendingSettings);
        this.library = next;
      });
      this.library = await repository.load();
    })();
    return this.loading;
  }

  /** Volle Oberfläche: laden, Einstellungen sichern, Icons, Startgruppe. Mehrfacher Aufruf schadet nicht. */
  async init(): Promise<void> {
    await this.load();
    if (this.initialized) return;
    this.initialized = true;
    // Gesammelte Einstellungen nicht verlieren, wenn der Tab verschwindet.
    const flush = (): void => void this.commitSettings();
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => (this.systemDark = e.matches));
    this.siteAccess = await hasSiteAccess();
    onSiteAccessChange((granted) => {
      const newlyGranted = granted && !this.siteAccess;
      this.siteAccess = granted;
      if (newlyGranted) void commands.retryMissingAutoIcons();
    });
    this.autoIcons.onProgress((n) => (this.autoIconPending = n));
    this.selectGroup(this.startGroupId(), false);
  }

  /** Zurück zur zuletzt gezeigten Gruppe (etwa aus der Bibliothek), sonst zur Startgruppe. */
  returnToGroup(): void {
    const known = this.shownGroupId && this.groups.some((g) => g.id === this.shownGroupId);
    this.selectGroup(known ? this.shownGroupId! : this.startGroupId(), false);
  }

  private startGroupId(): string {
    const lib = this.library!;
    const { group, lastGroupId } = lib.settings.startup;
    const exists = (id: string | null | undefined): id is string => !!id && lib.groups.some((g) => g.id === id);
    if (group === 'last' && exists(lastGroupId)) return lastGroupId;
    if (typeof group === 'object' && exists(group.groupId)) return group.groupId;
    return defaultGroup(lib).id;
  }

  // -- Auswahl und Blättern ---------------------------------------------------

  selectGroup(groupId: string, remember = true): void {
    this.view = { kind: 'group', groupId };
    this.shownGroupId = groupId;
    this.page = 0;
    this.searchText = '';
    if (remember && this.settings.startup.lastGroupId !== groupId) void commands.rememberGroup(groupId);
  }

  selectLibrary(filter?: LibraryFilter): void {
    this.view = { kind: 'library' };
    if (filter) this.libraryFilter = filter;
    this.searchText = '';
  }

  selectCleanup(): void {
    this.view = { kind: 'cleanup' };
    this.searchText = '';
  }

  selectSmart(smart: SmartView): void {
    this.view = { kind: 'smart', smart };
    this.page = 0;
    this.searchText = '';
  }

  goToPage(page: number): void {
    this.page = Math.max(0, Math.min(page, this.pageSlice.pageCount - 1));
  }

  nextPage(): void {
    this.goToPage(this.pageSlice.page + 1);
  }

  prevPage(): void {
    this.goToPage(this.pageSlice.page - 1);
  }

  // -- Einstellungen: sofort sichtbar, gesammelt gespeichert ------------------

  patchSettings(patch: SettingsPatch): void {
    if (!this.library) return;
    applySettingsPatch(this.library.settings, patch);
    applySettingsPatch(this.pendingSettings as Partial<Settings>, patch);
    if (this.settingsTimer) clearTimeout(this.settingsTimer);
    this.settingsTimer = setTimeout(() => void this.commitSettings(), SETTINGS_COMMIT_DELAY_MS);
  }

  async commitSettings(): Promise<void> {
    if (this.settingsTimer) clearTimeout(this.settingsTimer);
    this.settingsTimer = null;
    const patch = this.pendingSettings;
    if (Object.keys(patch).length === 0) return;
    this.pendingSettings = {};
    try {
      await commands.updateSettings(patch);
    } catch (error) {
      // Nicht gespeicherte Werte zurückmischen, neuere Eingaben haben Vorrang.
      const newer = this.pendingSettings;
      this.pendingSettings = patch;
      applySettingsPatch(this.pendingSettings as Partial<Settings>, newer);
      console.warn('[FavGrid]', error);
      toasts.error(t('errorGeneric'));
    }
  }

  // -- Datenaktionen mit Rückmeldung -------------------------------------------

  /** Führt eine Aktion aus und meldet Fehler, statt sie zu verschlucken. */
  async run<T>(action: () => Promise<T>, success?: string): Promise<T | undefined> {
    try {
      const result = await action();
      if (success) toasts.show(success);
      return result;
    } catch (error) {
      console.warn('[FavGrid]', error);
      toasts.error(t('errorGeneric'));
      return undefined;
    }
  }

  /** Legt Favoriten in den Papierkorb und bietet Rückgängig an. */
  async trashFavorites(ids: string[]): Promise<void> {
    const entries = await this.run(() => commands.trashFavorites(ids));
    if (!entries || entries.length === 0) return;
    this.offerUndo(entries, ids.length === 1 ? t('toastMovedToTrash') : t('toastMovedToTrashMany', ids.length));
  }

  async trashGroup(group: Group): Promise<void> {
    const entry = await this.run(() => commands.trashGroup(group.id));
    if (!entry) return;
    if (this.currentGroup?.id === group.id) this.selectGroup(defaultGroup(this.library!).id);
    this.offerUndo([entry], t('toastGroupMovedToTrash', group.name));
  }

  private offerUndo(entries: TrashEntry[], text: string): void {
    toasts.show(text, 'info', {
      label: t('undo'),
      run: async () => {
        await this.run(() => commands.restoreFromTrash(entries.map((e) => e.id)), t('toastRestored'));
      }
    });
  }

  openFavorite(fav: Favorite, event: MouseEvent | KeyboardEvent): void {
    const newTabByDefault = this.settings.navigation.clickBehavior === 'newTab';
    const modifier = event.ctrlKey || event.metaKey;
    const inNewTab = newTabByDefault !== modifier;
    void commands.recordVisit(fav.id);
    if (inNewTab) platform.openInNewTab(fav.url, !event.shiftKey);
    else void this.commitSettings().finally(() => (window.location.href = fav.url));
  }

  /**
   * Am Telefon öffnet jeder Favorit außerhalb der App, in Safari (Nutzer 12.12.2026). Das Öffnen selbst macht ein echter
   * Link mit target="_blank": nur ihn reicht iOS aus der Web-App vom Home-Bildschirm zuverlässig an Safari weiter.
   * Hier wird nur der Besuch vermerkt.
   */
  noteOpenedOutside(fav: Favorite): void {
    void commands.recordVisit(fav.id);
  }

  openInBackground(fav: Favorite): void {
    void commands.recordVisit(fav.id);
    platform.openInNewTab(fav.url, false);
  }

  confirm(dialog: Omit<Extract<Dialog, { kind: 'confirm' }>, 'kind'>): void {
    this.dialog = { kind: 'confirm', ...dialog };
  }

  closeDialog(): void {
    this.dialog = null;
  }
}

export const app = new NewtabState();

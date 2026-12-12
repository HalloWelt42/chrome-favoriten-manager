<script lang="ts">
  /**
   * Bibliothek: alle Favoriten als Liste. Filter oben, Text aus dem Suchfeld im Kopf, Sortierung
   * über die Spaltenköpfe. Klick wählt (Umschalt wählt einen Bereich), Doppelklick bearbeitet,
   * Rechtsklick zeigt das Favoritenmenü. Gewählte Einträge lassen sich gemeinsam verschieben,
   * archivieren oder in den Papierkorb legen. Die Liste lädt beim Rollen nach.
   */
  import * as commands from '../../app/commands';
  import {
    DEFAULT_DESCENDING,
    filterCounts,
    isPlainHttp,
    LIBRARY_FILTERS,
    libraryFacts,
    libraryList,
    type LibraryFilter,
    type LibrarySort,
    type LibrarySortKey
  } from '../../domain/libraryList';
  import type { Favorite } from '../../domain/types';
  import { favoriteName } from '../../domain/views';
  import { formatNumber, t, uiLanguage, type MessageKey } from '../../i18n';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { menu } from '../../ui/menu.svelte';
  import { editFavorite, favoriteMenu } from '../menus';
  import { app } from '../state.svelte';

  const CHUNK = 120;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const FILTER_LABELS: Record<LibraryFilter, MessageKey> = {
    all: 'filterAll',
    home: 'filterHome',
    never: 'filterNever',
    duplicate: 'filterDuplicate',
    noIcon: 'filterNoIcon',
    http: 'filterHttp',
    archived: 'filterArchived'
  };

  const COLUMNS: { key: LibrarySortKey; label: MessageKey; numeric?: boolean }[] = [
    { key: 'name', label: 'colName' },
    { key: 'url', label: 'colUrl' },
    { key: 'group', label: 'colGroup' },
    { key: 'visits', label: 'colVisits', numeric: true },
    { key: 'lastVisited', label: 'colLastVisited', numeric: true }
  ];

  let sort = $state<LibrarySort>({ key: 'lastVisited', descending: true });
  let selected = $state(new Set<string>());
  let anchor: string | null = null;
  let shown = $state(CHUNK);
  let scroller: HTMLDivElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();

  const facts = $derived(libraryFacts(app.library!));
  const counts = $derived(filterCounts(app.library!, facts));
  const list = $derived(libraryList(app.library!, { filter: app.libraryFilter, text: app.searchText, sort }, facts));
  const visible = $derived(list.slice(0, shown));
  const selection = $derived(list.filter((f) => selected.has(f.id)));
  const allSelected = $derived(list.length > 0 && selection.length === list.length);
  const allArchived = $derived(selection.length > 0 && selection.every((f) => f.archivedAt !== null));

  // Neue Auswahl der Liste beginnt oben und ohne gewählte Einträge.
  $effect(() => {
    void app.libraryFilter;
    void app.searchText;
    void sort.key;
    void sort.descending;
    shown = CHUNK;
    selected = new Set();
    anchor = null;
    scroller?.scrollTo({ top: 0 });
  });

  // Weggefallene Einträge (gelöscht, anderswo geändert) aus der Auswahl nehmen.
  $effect(() => {
    const ids = new Set(list.map((f) => f.id));
    if ([...selected].some((id) => !ids.has(id))) selected = new Set([...selected].filter((id) => ids.has(id)));
  });

  $effect(() => {
    if (!scroller || !sentinel) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && shown < list.length) shown += CHUNK;
    }, { root: scroller, rootMargin: '400px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  // Fehlende Icons der gezeigten Zeilen suchen.
  $effect(() => {
    if (app.settings.icons.autoDetect) app.autoIcons.enqueue(visible.filter((f) => f.archivedAt === null));
  });

  function sortBy(key: LibrarySortKey): void {
    sort = sort.key === key ? { key, descending: !sort.descending } : { key, descending: DEFAULT_DESCENDING[key] };
  }

  function toggle(fav: Favorite, event: MouseEvent | KeyboardEvent): void {
    const next = new Set(selected);
    if (event.shiftKey && anchor) {
      const from = list.findIndex((f) => f.id === anchor);
      const to = list.findIndex((f) => f.id === fav.id);
      if (from !== -1 && to !== -1) {
        for (const f of list.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(f.id);
        selected = next;
        return;
      }
    }
    if (next.has(fav.id)) next.delete(fav.id);
    else next.add(fav.id);
    anchor = fav.id;
    selected = next;
  }

  function toggleAll(): void {
    selected = allSelected ? new Set() : new Set(list.map((f) => f.id));
  }

  function lastVisited(fav: Favorite): string {
    if (!fav.lastVisited) return t('lastNever');
    const days = Math.round((Date.now() - fav.lastVisited) / DAY_MS);
    if (days > 60) return new Date(fav.lastVisited).toLocaleDateString(uiLanguage(), { dateStyle: 'medium' });
    return new Intl.RelativeTimeFormat(uiLanguage(), { numeric: 'auto', style: 'short' }).format(-days, 'day');
  }

  function shortUrl(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  }

  function openGroupMenu(event: MouseEvent): void {
    const ids = selection.map((f) => f.id);
    menu.open(
      event,
      app.groups.map((g) => ({
        label: `${g.icon} ${g.name}`,
        icon: 'fa-solid fa-folder',
        run: () => app.run(() => commands.moveFavorites(ids, g.id), t('toastMovedTo', g.name))
      }))
    );
  }

  async function archiveSelection(): Promise<void> {
    const ids = selection.map((f) => f.id);
    if (allArchived) await app.run(() => commands.unarchiveFavorites(ids), t('toastUnarchived', formatNumber(ids.length)));
    else await app.run(() => commands.archiveFavorites(ids), t('toastArchived', formatNumber(ids.length)));
  }

  function trashSelection(): void {
    void app.trashFavorites(selection.map((f) => f.id));
  }
</script>

<section class="library" aria-label={t('library')}>
  <h1>{t('library')} <small>{t('libraryIntro', formatNumber(app.library!.favorites.length))}</small></h1>

  <div class="filters" role="toolbar" aria-label={t('libraryFiltersLabel')}>
    {#each LIBRARY_FILTERS as key (key)}
      <button type="button" class="chip" class:on={app.libraryFilter === key} aria-pressed={app.libraryFilter === key} disabled={key !== 'all' && counts[key] === 0} onclick={() => (app.libraryFilter = key)}>
        {t(FILTER_LABELS[key])} <b>{formatNumber(counts[key])}</b>
      </button>
    {/each}
  </div>

  <div class="table" role="grid" aria-multiselectable="true" aria-rowcount={list.length} bind:this={scroller}>
    <div class="row head" role="row">
      <span role="columnheader">
        <button type="button" class="check" class:on={allSelected} role="checkbox" aria-checked={allSelected} title={t('selectAllTitle')} aria-label={t('selectAllTitle')} onclick={toggleAll}>
          {#if allSelected}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
        </button>
      </span>
      <span role="columnheader"></span>
      {#each COLUMNS as column (column.key)}
        <span role="columnheader" class:num={column.numeric} aria-sort={sort.key === column.key ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
          <button type="button" class="sort" class:on={sort.key === column.key} title={t('sortByColumn', t(column.label))} onclick={() => sortBy(column.key)}>
            {t(column.label)}
            {#if sort.key === column.key}<i class="fa-solid {sort.descending ? 'fa-arrow-down' : 'fa-arrow-up'}" aria-hidden="true"></i>{/if}
          </button>
        </span>
      {/each}
      <span role="columnheader" class="num">{t('colStatus')}</span>
    </div>

    <div class="body" role="rowgroup">
      {#each visible as fav (fav.id)}
        {@const group = facts.groups.get(fav.groupId)}
        {@const on = selected.has(fav.id)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          class="row"
          class:on
          class:archived={fav.archivedAt !== null}
          role="row"
          aria-selected={on}
          tabindex="-1"
          onclick={(e) => toggle(fav, e)}
          ondblclick={() => editFavorite(fav)}
          onauxclick={(e) => e.button === 1 && app.openInBackground(fav)}
          oncontextmenu={(e) => menu.open(e, favoriteMenu(fav))}
        >
          <span role="gridcell">
            <button type="button" class="check" class:on role="checkbox" aria-checked={on} aria-label={t('librarySelectRow', favoriteName(fav))} onclick={(e) => { e.stopPropagation(); toggle(fav, e); }}>
              {#if on}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
            </button>
          </span>
          <span role="gridcell" class="thumb"><FavIcon iconRef={fav.icon.ref} name={favoriteName(fav)} seed={fav.url} /></span>
          <span role="gridcell" class="name" title={favoriteName(fav)}>{favoriteName(fav)}</span>
          <span role="gridcell" class="url" title={fav.url}>{shortUrl(fav.url)}</span>
          <span role="gridcell" class="group">{group ? `${group.icon} ${group.name}` : ''}</span>
          <span role="gridcell" class="num">{formatNumber(fav.visitCount)}</span>
          <span role="gridcell" class="num">{lastVisited(fav)}</span>
          <span role="gridcell" class="num status">
            {#if fav.archivedAt !== null}<i class="fa-solid fa-box-archive" title={t('statusArchived')} aria-label={t('statusArchived')}></i>{/if}
            {#if facts.duplicates.has(fav.id)}<i class="fa-regular fa-clone" title={t('statusDuplicate')} aria-label={t('statusDuplicate')}></i>{/if}
            {#if isPlainHttp(fav)}<i class="fa-solid fa-lock-open" title={t('statusHttp')} aria-label={t('statusHttp')}></i>{/if}
          </span>
        </div>
      {/each}
      {#if list.length === 0}<p class="empty">{t('libraryEmpty')}</p>{/if}
      <div class="sentinel" bind:this={sentinel} aria-hidden="true"></div>
    </div>
  </div>

  {#if selection.length > 0}
    <div class="actions" role="toolbar" aria-label={t('selectedCount', formatNumber(selection.length))}>
      <span class="n">{t('selectedCount', formatNumber(selection.length))}</span>
      <button type="button" class="action" onclick={openGroupMenu}><i class="fa-solid fa-layer-group" aria-hidden="true"></i> {t('actionGroup')}</button>
      <button type="button" class="action" onclick={archiveSelection}>
        <i class="fa-solid {allArchived ? 'fa-box-open' : 'fa-box-archive'}" aria-hidden="true"></i> {t(allArchived ? 'actionUnarchive' : 'actionArchive')}
      </button>
      <button type="button" class="action" title={t('menuTrash')} aria-label={t('menuTrash')} onclick={trashSelection}><i class="fa-regular fa-trash-can" aria-hidden="true"></i></button>
      <button type="button" class="action" title={t('actionClearSelection')} aria-label={t('actionClearSelection')} onclick={() => (selected = new Set())}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </div>
  {/if}
</section>

<style>
  .library {
    position: relative;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    gap: 14px;
    padding: 6px 0 20px;
  }

  h1 {
    margin: 0;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: var(--fs-title);
  }

  h1 small {
    font-size: var(--fs-base);
    font-weight: 500;
    color: var(--text-muted);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 38px;
    padding: 0 12px;
    border: none;
    border-radius: var(--radius-s);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .chip b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .chip:focus-visible {
    outline: none;
  }

  .chip:hover:not(:disabled),
  .chip:focus-visible,
  .chip.on {
    background: var(--surface-select);
    color: var(--text);
  }

  .chip.on {
    font-weight: 600;
  }

  .chip:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .table {
    min-height: 0;
    overflow-y: auto;
    border-radius: var(--radius-m);
    background: var(--surface-raised);
    backdrop-filter: var(--glass);
    border: 1px solid var(--line);
  }

  .body {
    padding-bottom: 72px;
  }

  .row {
    display: grid;
    grid-template-columns: 28px 26px minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 0.8fr) 5.5em 7.5em 4.5em;
    column-gap: 14px;
    align-items: center;
    min-height: 46px;
    padding: 0 14px;
    border-bottom: 1px solid var(--line);
    font-size: var(--fs-small);
    cursor: default;
  }

  .row > * {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row:not(.head):hover {
    background: var(--surface-hover);
  }

  .row.on,
  .row.on:hover {
    background: var(--surface-select);
  }

  .row.archived .name,
  .row.archived .thumb {
    opacity: 0.6;
  }

  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--surface-solid);
    min-height: 42px;
    color: var(--text-faint);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .sort {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    padding: 4px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
  }

  .sort:focus-visible {
    outline: none;
    color: var(--text);
  }

  .sort:hover,
  .sort.on {
    color: var(--text);
  }

  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
  }

  .head .num .sort {
    justify-content: flex-end;
  }

  .thumb {
    display: flex;
    width: 22px;
    height: 22px;
    --fav-icon-size: 22px;
  }

  .url {
    color: var(--text-faint);
    font-family: ui-monospace, Menlo, monospace;
    font-size: calc(var(--fs-small) - 1px);
  }

  .group {
    color: var(--text-muted);
  }

  .status {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    color: var(--text-faint);
  }

  .check {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: var(--line-strong);
    color: var(--accent-contrast);
    font-size: 11px;
  }

  .check:focus-visible {
    outline: none;
    background: color-mix(in srgb, var(--accent) 50%, var(--line-strong));
  }

  .check.on {
    background: var(--accent);
  }

  .empty {
    margin: 0;
    padding: 28px;
    text-align: center;
    color: var(--text-muted);
  }

  .sentinel {
    height: 1px;
  }

  .actions {
    position: absolute;
    bottom: 32px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px 8px 18px;
    border-radius: var(--radius-m);
    background: var(--surface-solid);
    box-shadow: var(--shadow);
    white-space: nowrap;
  }

  .actions .n {
    margin-right: 8px;
    font-weight: 700;
  }

  .action {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    min-width: 40px;
    justify-content: center;
    padding: 0 12px;
    border: none;
    border-radius: var(--radius-s);
    background: var(--surface-hover);
    color: var(--text);
    font-weight: 600;
    font-size: var(--fs-small);
  }

  .action:focus-visible {
    outline: none;
  }

  .action:hover,
  .action:focus-visible {
    background: var(--surface-select);
  }

  @media (max-width: 1100px) {
    .row {
      grid-template-columns: 28px 26px minmax(0, 1.3fr) minmax(0, 1fr) 5em 4.5em;
    }

    .row > :nth-child(5),
    .row > :nth-child(7) {
      display: none;
    }
  }
</style>

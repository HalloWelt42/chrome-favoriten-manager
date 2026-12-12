<script lang="ts">
  /**
   * Bibliothek am Telefon: alle Favoriten als Liste, Filter als Reiter, Text aus dem Suchfeld.
   * Tippen öffnet, langes Drücken zeigt das Blatt. Die Liste lädt beim Rollen nach.
   */
  import { DEFAULT_DESCENDING, filterCounts, LIBRARY_FILTERS, libraryFacts, libraryList, type LibrarySort, type LibrarySortKey } from '../domain/libraryList';
  import { formatDateTime, formatNumber, t, type MessageKey } from '../i18n';
  import { LIBRARY_FILTER_LABELS } from '../newtab/labels';
  import { app } from '../newtab/state.svelte';
  import FavoriteRow from './FavoriteRow.svelte';
  import { mobile } from './ui.svelte';

  const CHUNK = 80;
  const SORTS: { key: LibrarySortKey; label: MessageKey }[] = [
    { key: 'lastVisited', label: 'colLastVisited' },
    { key: 'visits', label: 'colVisits' },
    { key: 'name', label: 'colName' },
    { key: 'group', label: 'colGroup' }
  ];

  let sort = $state<LibrarySort>({ key: 'lastVisited', descending: true });
  let shown = $state(CHUNK);
  let scroller: HTMLDivElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();

  const facts = $derived(libraryFacts(app.library!));
  const counts = $derived(filterCounts(app.library!, facts));
  const filters = $derived(LIBRARY_FILTERS.filter((f) => f === 'all' || f === app.libraryFilter || counts[f] > 0));
  const list = $derived(libraryList(app.library!, { filter: app.libraryFilter, text: app.searchText, sort }, facts));
  const groups = $derived(new Map(app.groups.map((g) => [g.id, g])));
  const sortLabel = $derived(SORTS.find((s) => s.key === sort.key)?.label ?? 'colName');

  $effect(() => {
    void app.libraryFilter;
    void app.searchText;
    void sort.key;
    shown = CHUNK;
    scroller?.scrollTo({ top: 0 });
  });

  $effect(() => {
    if (!sentinel || !scroller) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) shown += CHUNK;
    }, { root: scroller, rootMargin: '400px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  function openSort(): void {
    mobile.openSheet({
      kind: 'actions',
      title: t('sortTitle', t(sortLabel)),
      items: SORTS.map((s) => ({
        label: t(s.label),
        icon: s.key === sort.key ? 'fa-solid fa-check' : 'fa-regular fa-circle',
        run: () => (sort = { key: s.key, descending: DEFAULT_DESCENDING[s.key] })
      }))
    });
  }

  function meta(lastVisited: number | null, visits: number): string {
    if (sort.key === 'visits') return formatNumber(visits);
    if (sort.key === 'lastVisited' && lastVisited) return formatDateTime(lastVisited);
    return '';
  }
</script>

<div class="scroller" bind:this={scroller}>
  <div class="chips">
    {#each filters as filter (filter)}
      <button type="button" class="chip" class:active={app.libraryFilter === filter} onclick={() => (app.libraryFilter = filter)}>
        {t(LIBRARY_FILTER_LABELS[filter])}<span class="count">{formatNumber(counts[filter])}</span>
      </button>
    {/each}
  </div>
  <div class="title">
    <b>{t('library')}</b>
    <span class="count">{formatNumber(list.length)}</span>
    <button type="button" class="sort" onclick={openSort}>
      <i class="fa-solid fa-arrow-down-wide-short" aria-hidden="true"></i>{t(sortLabel)}
    </button>
  </div>
  {#each list.slice(0, shown) as favorite (favorite.id)}
    <FavoriteRow {favorite} group={groups.get(favorite.groupId)} query={app.searchText} meta={meta(favorite.lastVisited, favorite.visitCount)} />
  {:else}
    <p class="empty">{t('searchNoResults')}</p>
  {/each}
  <div bind:this={sentinel}></div>
</div>

<style>
  .scroller {
    height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 12px 24px;
  }

  .chips {
    display: flex;
    gap: 6px;
    margin: 0 -12px 10px;
    padding: 4px 12px 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chips::-webkit-scrollbar {
    display: none;
  }

  .chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    white-space: nowrap;
  }

  .chip.active {
    border-color: transparent;
    background: var(--surface-select);
    color: var(--text);
  }

  .count {
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 4px 4px 8px;
  }

  .title b {
    font-size: var(--fs-title);
  }

  .sort {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    margin-left: auto;
    border: none;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .empty {
    margin: 40px 16px;
    text-align: center;
    color: var(--text-muted);
  }
</style>

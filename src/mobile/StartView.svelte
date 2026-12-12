<script lang="ts">
  /**
   * Start am Telefon: Kopf der Gruppe (oder automatischen Gruppe) mit Sortierung, darunter das
   * Raster, das senkrecht rollt. Beim Anordnen steht an der Zielstelle eine Lücke. Mit Text im
   * Suchfeld zeigt die Fläche die Treffer aus allen Gruppen.
   */
  import { SORT_MODES } from '../domain/settingsSpec';
  import { formatNumber, t } from '../i18n';
  import { SORT_LABELS, SORT_SHORT_LABELS } from '../newtab/labels';
  import { SMART_META } from '../newtab/smartMeta';
  import { app } from '../newtab/state.svelte';
  import { drag } from './drag.svelte';
  import SearchResults from './SearchResults.svelte';
  import Tile from './Tile.svelte';
  import { mobile } from './ui.svelte';

  /** Kacheln je Schub; große Gruppen (tausende Favoriten) laden beim Rollen nach. */
  const CHUNK = 96;

  let scroller: HTMLDivElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();
  let shown = $state(CHUNK);

  const group = $derived(app.view.kind === 'group' ? app.currentGroup : undefined);
  const smart = $derived(app.view.kind === 'smart' ? SMART_META[app.view.smart] : undefined);
  const arranging = $derived(mobile.arranging && drag.available);

  function openSort(): void {
    mobile.openSheet({
      kind: 'actions',
      title: t('sortTitle', t(SORT_LABELS[app.settings.view.sort])),
      items: SORT_MODES.map((mode) => ({
        label: t(SORT_LABELS[mode]),
        icon: mode === app.settings.view.sort ? 'fa-solid fa-check' : 'fa-regular fa-circle',
        run: () => app.patchSettings({ view: { sort: mode } })
      }))
    });
  }

  function addHere(): void {
    if (group) app.dialog = { kind: 'favorite', favoriteId: null, groupId: group.id };
  }

  // Beim Gruppenwechsel oben beginnen.
  $effect(() => {
    void app.viewKey;
    shown = CHUNK;
    scroller?.scrollTo({ top: 0 });
  });

  $effect(() => {
    if (!sentinel || !scroller) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) shown += CHUNK;
    }, { root: scroller, rootMargin: '600px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });
</script>

<div class="scroller" bind:this={scroller}>
  {#if app.searching}
    <SearchResults />
  {:else}
    <div class="title">
      {#if group}
        <b><span class="emoji">{group.icon}</span> {group.name}</b>
      {:else if smart}
        <b><i class={smart.icon} aria-hidden="true"></i> {smart.label()}</b>
      {/if}
      <span class="count">{formatNumber(app.groupFavorites.length)}</span>
      {#if mobile.arranging}
        <span class="hint">{t('mobileArrangeHint')}</span>
      {:else if group}
        <button type="button" class="sort" data-action="sort" title={t('sortTitle', t(SORT_LABELS[app.settings.view.sort]))} onclick={openSort}>
          <i class="fa-solid fa-arrow-down-wide-short" aria-hidden="true"></i>{t(SORT_SHORT_LABELS[app.settings.view.sort])}
        </button>
      {/if}
    </div>

    <div class="grid">
      {#if group && !mobile.arranging}
        <button type="button" class="add" data-action="add" onclick={addHere}>
          <span class="icon"><i class="fa-solid fa-plus" aria-hidden="true"></i></span>
          {#if app.settings.labels.show}<span class="label">{t('mobileNew')}</span>{/if}
        </button>
      {/if}
      {#if arranging}
        {#each drag.entries.slice(0, shown) as entry, index (entry.kind === 'slot' ? '' : entry.favorite.id)}
          <div class="cell" data-slot={index}>
            {#if entry.kind === 'slot'}
              <span class="gap"></span>
            {:else}
              <Tile favorite={entry.favorite} scroller={scroller ?? null} />
            {/if}
          </div>
        {/each}
      {:else}
        {#each app.visibleList.slice(0, shown) as favorite (favorite.id)}
          <div class="cell"><Tile {favorite} scroller={scroller ?? null} /></div>
        {/each}
      {/if}
    </div>

    <div bind:this={sentinel}></div>

    {#if app.groupFavorites.length === 0}
      <p class="empty">{smart ? smart.empty() : t('groupEmpty')}</p>
    {/if}
  {/if}
</div>

{#if drag.active}
  <div class="ghost" style:left="{drag.ghost.x}px" style:top="{drag.ghost.y}px" style:width="{drag.ghost.size}px" aria-hidden="true">
    <Tile favorite={drag.active} scroller={null} />
  </div>
{/if}

<style>
  .scroller {
    height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 12px 24px;
    -webkit-overflow-scrolling: touch;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 4px 4px 14px;
    min-width: 0;
  }

  .title b {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-title);
  }

  .count {
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  .sort,
  .hint {
    margin-left: auto;
    flex: none;
    color: var(--text-muted);
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .sort {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    max-width: 50%;
    border: none;
    background: none;
    font-family: inherit;
    white-space: nowrap;
    overflow: hidden;
  }

  .grid {
    --m-icon: min(var(--icon-size), 62px);
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    gap: 18px 6px;
  }

  .cell {
    display: grid;
    min-width: 0;
  }

  .add {
    display: grid;
    justify-items: center;
    gap: 7px;
    border: none;
    background: none;
    padding: 0;
    color: inherit;
    font: inherit;
  }

  .add .icon {
    display: grid;
    place-items: center;
    width: var(--m-icon);
    height: var(--m-icon);
    border-radius: var(--tile-radius);
    background: color-mix(in srgb, var(--accent) 28%, var(--tile-bg));
    backdrop-filter: blur(var(--tile-blur));
    color: var(--text);
    font-size: 22px;
  }

  .add .label {
    font-size: min(var(--label-size), 14px);
    font-weight: var(--label-weight);
    color: var(--label-color);
  }

  .gap {
    justify-self: center;
    width: var(--m-icon);
    height: var(--m-icon);
    border: 2px dashed var(--surface-select);
    border-radius: var(--tile-radius);
  }

  .ghost {
    --m-icon: min(var(--icon-size), 62px);
    position: fixed;
    z-index: 80;
    pointer-events: none;
    transform: scale(1.12);
    filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.6));
  }

  .empty {
    margin: 40px 16px;
    text-align: center;
    color: var(--text-muted);
  }

  .emoji {
    font-size: 0.95em;
  }
</style>

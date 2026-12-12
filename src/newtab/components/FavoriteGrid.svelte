<script lang="ts">
  /**
   * Raster der aktuellen Seite. Auf jeder Seite einer Gruppe steht vorn die Hinzufügen-Kachel.
   * Beim Ziehen zeigt das Raster die angeordnete Liste (Lücke statt gezogener Kachel), am Rand
   * liegen Blätterzonen. Gibt es mehrere Seiten, füllen unsichtbare Plätze jede Seite auf,
   * damit die Kacheln beim Blättern an derselben Stelle stehen.
   */
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { favoriteName, itemsPerPage, paginate } from '../../domain/views';
  import { t } from '../../i18n';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { arrange } from '../arrange';
  import { EDGE_FLIP_MS, reorder } from '../reorder.svelte';
  import { SMART_META } from '../smartMeta';
  import { app } from '../state.svelte';
  import FavoriteTile from './FavoriteTile.svelte';
  import TileSlot from './TileSlot.svelte';

  const REFLOW_MS = 180;

  const WHEEL_COOLDOWN_MS = 350;
  const SWIPE_MIN_PX = 60;

  let lastPage = 0;
  let direction = $state(1);
  let lastWheel = 0;
  let touchStart: { x: number; y: number } | null = null;
  let viewport: HTMLDivElement | undefined = $state();
  let grid: HTMLDivElement | undefined = $state();
  /** Verkleinerung, damit das eingestellte Raster in kleine Fenster passt (nie Vergrößerung). */
  let scale = $state(1);

  function fit(): void {
    if (!viewport || !grid) return;
    const width = grid.offsetWidth;
    const height = grid.offsetHeight;
    if (!width || !height) return;
    // Die Beschriftung ragt je Seite um gut einen halben Abstand über die äußeren Kacheln hinaus.
    const overhang = parseFloat(getComputedStyle(grid).columnGap) || 0;
    scale = Math.min(1, viewport.clientWidth / (width + overhang), viewport.clientHeight / height);
  }

  $effect(() => {
    const el = viewport;
    const inner = grid;
    if (!el || !inner) return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    observer.observe(inner);
    return () => observer.disconnect();
  });

  // Mausrad braucht einen nicht-passiven Empfänger, sonst rollt die Seite mit.
  $effect(() => {
    const el = viewport;
    if (!el) return;
    el.addEventListener('wheel', onwheel, { passive: false });
    return () => el.removeEventListener('wheel', onwheel);
  });

  const withAdd = $derived(app.arrangeable);
  const perItems = $derived(itemsPerPage(app.perPage, withAdd));
  const entries = $derived(arrange(app.visibleList, reorder.active?.id ?? null, reorder.target));
  const slice = $derived(paginate(entries, app.page, app.perPage, withAdd));
  const fillers = $derived(slice.pageCount > 1 ? perItems - slice.items.length : 0);
  const transition = $derived(app.settings.animations.pageTransition);
  const dragging = $derived(reorder.active);
  const hasPrev = $derived(slice.page > 0);
  const hasNext = $derived(slice.page < slice.pageCount - 1);

  $effect(() => {
    const page = slice.page;
    direction = page >= lastPage ? 1 : -1;
    lastPage = page;
  });

  // Fehlende Icons der sichtbaren Seite suchen, danach die nächste Seite vorbereiten.
  $effect(() => {
    if (!app.settings.icons.autoDetect) return;
    app.autoIcons.enqueue(app.pageSlice.items);
    const start = (app.pageSlice.page + 1) * perItems;
    app.autoIcons.enqueue(app.visibleList.slice(start, start + app.perPage));
  });

  function pageIn(node: Element) {
    if (transition === 'slide') return fly(node, { x: direction * 60, duration: 220 });
    if (transition === 'fade') return fade(node, { duration: 200 });
    return { duration: 0 };
  }

  function onwheel(event: WheelEvent): void {
    if (!app.settings.navigation.mousewheel || app.dialog) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel < WHEEL_COOLDOWN_MS) return;
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 4) return;
    lastWheel = now;
    if (delta > 0) app.nextPage();
    else app.prevPage();
  }

  function ontouchstart(event: TouchEvent): void {
    const touch = event.touches[0];
    touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function ontouchend(event: TouchEvent): void {
    const touch = event.changedTouches[0];
    if (!touchStart || !touch || !app.settings.navigation.swipe) return;
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) app.nextPage();
    else app.prevPage();
  }

  function addHere(): void {
    app.dialog = { kind: 'favorite', favoriteId: null, groupId: app.currentGroup!.id, index: slice.page * perItems };
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="viewport" bind:this={viewport} {ontouchstart} {ontouchend}>
  {#key `${app.viewKey}:${slice.page}:${app.searching}`}
    <div class="grid" data-grid bind:this={grid} style:transform={scale < 1 ? `scale(${scale})` : null} in:pageIn>
      {#if withAdd}
        <button type="button" class="add" data-entry-add={slice.page} title={t('addFavoriteTitle')} onclick={addHere}>
          <span class="icon"><i class="fa-solid fa-plus" aria-hidden="true"></i></span>
          {#if app.settings.labels.show}<span class="label">{t('add')}</span>{/if}
        </button>
      {/if}
      {#each slice.items as entry, index (entry.kind === 'slot' ? '' : entry.favorite.id)}
        <div class="cell" data-entry={slice.page * perItems + index} animate:flip={{ duration: REFLOW_MS }}>
          {#if entry.kind === 'slot'}
            <TileSlot kind="slot" />
          {:else}
            <FavoriteTile favorite={entry.favorite} />
          {/if}
        </div>
      {/each}
      {#each { length: fillers } as _, index (index)}
        <TileSlot kind="filler" />
      {/each}
    </div>
  {/key}
  {#if dragging}
    <div class="edge prev" class:possible={hasPrev} class:armed={reorder.edge === 'prev'} data-edge="prev">
      {#if hasPrev}
        <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
        <span>{t('pageN', slice.page)}</span>
        {#key reorder.edgeRound}<span class="run" style:--run={`${EDGE_FLIP_MS}ms`}><b></b></span>{/key}
      {/if}
    </div>
    <div class="edge next" class:possible={hasNext} class:armed={reorder.edge === 'next'} data-edge="next">
      {#if hasNext}
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
        <span>{t('pageN', slice.page + 2)}</span>
        {#key reorder.edgeRound}<span class="run" style:--run={`${EDGE_FLIP_MS}ms`}><b></b></span>{/key}
      {/if}
    </div>
  {/if}
  {#if app.searching && slice.items.length === 0}
    <div class="empty">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <p>{t('searchNoResults')}</p>
    </div>
  {:else if !app.searching && app.groupFavorites.length === 0}
    <p class="empty-hint">{app.view.kind === 'smart' ? SMART_META[app.view.smart].empty() : t('groupEmpty')}</p>
  {/if}
  <div class="visually-hidden" aria-live="polite">{reorder.announcement}</div>
</div>

{#if dragging}
  <div class="ghost" style:left={`${reorder.ghost.x}px`} style:top={`${reorder.ghost.y}px`} aria-hidden="true">
    <span class="icon">
      <span class="image">
        <FavIcon iconRef={dragging.icon.ref} name={favoriteName(dragging)} seed={dragging.url} rounded={app.settings.grid.imageRadius} />
      </span>
    </span>
    {#if app.settings.labels.show}<span class="label">{favoriteName(dragging)}</span>{/if}
  </div>
{/if}

<style>
  .viewport {
    position: relative;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .grid {
    flex: none;
    transform-origin: center center;
    display: grid;
    grid-template-columns: repeat(var(--cols), var(--icon-size));
    gap: var(--grid-gap);
    justify-content: center;
    align-content: center;
  }

  .add {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: var(--icon-size);
    padding: 0;
    border: none;
    background: none;
  }

  .add .icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--icon-size);
    height: var(--icon-size);
    border-radius: var(--tile-radius);
    background: color-mix(in srgb, var(--accent) 22%, var(--tile-bg));
    backdrop-filter: blur(var(--tile-blur));
    color: var(--text);
    font-size: calc(var(--icon-size) * 0.32);
    transition: background var(--t-fast), transform var(--t-fast);
  }

  .add:hover .icon {
    background: color-mix(in srgb, var(--accent) 38%, var(--tile-bg));
    transform: translateY(-3px);
  }

  .cell {
    display: flex;
    justify-content: center;
  }

  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 6;
    width: 96px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: var(--label-color);
    font-weight: 600;
    pointer-events: auto;
  }

  .edge.prev {
    left: 0;
  }

  .edge.next {
    right: 0;
  }

  .edge.possible.prev {
    background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 22%, transparent), transparent);
  }

  .edge.possible.next {
    background: linear-gradient(270deg, color-mix(in srgb, var(--accent) 22%, transparent), transparent);
  }

  .edge.armed.prev {
    background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 45%, transparent), transparent);
  }

  .edge.armed.next {
    background: linear-gradient(270deg, color-mix(in srgb, var(--accent) 45%, transparent), transparent);
  }

  .edge i {
    font-size: 26px;
  }

  .edge .run {
    width: 52px;
    height: 5px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--label-color) 25%, transparent);
    overflow: hidden;
    visibility: hidden;
  }

  .edge.armed .run {
    visibility: visible;
  }

  .edge.armed .run b {
    display: block;
    height: 100%;
    background: var(--label-color);
    animation: run var(--run) linear forwards;
  }

  @keyframes run {
    from { width: 0; }
    to { width: 100%; }
  }

  .ghost {
    position: fixed;
    z-index: 100;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: var(--icon-size);
    pointer-events: none;
    transform: rotate(-3deg) scale(1.08);
    transform-origin: 30% 30%;
  }

  .ghost .icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--icon-size);
    height: var(--icon-size);
    border-radius: var(--tile-radius);
    background: color-mix(in srgb, var(--label-color) 22%, var(--tile-bg));
    backdrop-filter: blur(var(--tile-blur));
    box-shadow: 0 24px 48px rgba(0, 0, 0, 0.5);
  }

  .ghost .image {
    width: 70%;
    height: 70%;
    display: flex;
    --fav-icon-size: calc(var(--icon-size) * 0.7);
  }

  .ghost .label {
    max-width: calc(var(--icon-size) + var(--grid-gap) - 4px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--label-font);
    font-size: var(--label-size);
    font-weight: var(--label-weight);
    color: var(--label-color);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  }

  .add .label {
    font-family: var(--label-font);
    font-size: var(--label-size);
    font-weight: var(--label-weight);
    color: var(--label-color);
  }

  .empty {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    color: var(--text-muted);
    font-size: var(--fs-large);
  }

  .empty i {
    font-size: 36px;
    opacity: 0.6;
  }

  .empty-hint {
    margin: 18px 0 0;
    color: var(--label-color);
    opacity: 0.75;
  }
</style>

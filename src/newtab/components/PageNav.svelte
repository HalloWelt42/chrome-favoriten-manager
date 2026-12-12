<script lang="ts">
  /**
   * Seitenwahl: nummerierte Knöpfe (bei vielen Seiten mit Lücken), auf Wunsch mit Pfeilen.
   * Während ein Favorit gezogen wird, werden die Seiten zu großen Ablagezielen; Verweilen
   * über einer Seite blättert dorthin (reorder, erkannt über data-page-target).
   */
  import { itemsPerPage } from '../../domain/views';
  import { t } from '../../i18n';
  import { reorder } from '../reorder.svelte';
  import { app } from '../state.svelte';

  const MAX_NUMBERS = 12;

  const page = $derived(app.pageSlice.page);
  const count = $derived(app.pageSlice.pageCount);

  /** Seitenliste mit null als Lücke: 1 2 ... 6 [7] 8 ... 40 */
  const compact = $derived.by<(number | null)[]>(() => {
    const wanted = new Set([0, 1, count - 2, count - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < count));
    const sorted = [...wanted].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    sorted.forEach((p, i) => {
      if (i > 0 && p - sorted[i - 1]! > 1) out.push(null);
      out.push(p);
    });
    return out;
  });

  const targets = $derived(count <= MAX_NUMBERS ? Array.from({ length: count }, (_, i) => i) : compact);
  const arrows = $derived(app.settings.navigation.showArrows);
  const perItems = $derived(itemsPerPage(app.perPage, app.arrangeable));

  function onPage(index: number): number {
    return Math.max(0, Math.min(perItems, app.visibleList.length - index * perItems));
  }
</script>

<div class="pages" aria-label={t('pagesLabel')}>
  {#if reorder.active && count > 1}
    {#each targets as entry, index (index)}
      {#if entry === null}
        <span class="gap">...</span>
      {:else}
        <span class="target" class:active={entry === page} class:hover={entry === reorder.hoverPage} data-page-target={entry}>
          {t('pageN', entry + 1)}<small>{t('favoritesCount', onPage(entry))}</small>
        </span>
      {/if}
    {/each}
  {:else if count > 1}
    {#if arrows}
      <button type="button" class="num" disabled={page === 0} title={t('prevPage')} aria-label={t('prevPage')} onclick={() => app.prevPage()}>
        <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
      </button>
    {/if}
    {#each targets as entry, index (index)}
      {#if entry === null}
        <span class="gap">...</span>
      {:else}
        <button type="button" class="num" class:active={entry === page} aria-current={entry === page ? 'page' : undefined} title={t('pageN', entry + 1)} onclick={() => app.goToPage(entry)}>{entry + 1}</button>
      {/if}
    {/each}
    {#if arrows}
      <button type="button" class="num" disabled={page >= count - 1} title={t('nextPage')} aria-label={t('nextPage')} onclick={() => app.nextPage()}>
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
      </button>
    {/if}
  {/if}
</div>

<style>
  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    padding: 6px 0;
  }

  .num {
    min-width: 34px;
    height: 34px;
    padding: 0 10px;
    border-radius: var(--radius-s);
    border: none;
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .num:focus-visible {
    outline: none;
  }

  .num:focus-visible,
  .num:hover:not(:disabled) {
    color: var(--text);
    background: var(--surface-select);
  }

  .num.active {
    background: var(--surface-select);
    color: var(--text);
  }

  .num:disabled {
    opacity: 0.4;
    cursor: default;
  }

  /* Beim Ziehen gleich hoch wie sonst, damit das Raster nicht rutscht. */
  .pages:has(.target) {
    padding: 0;
  }

  .target {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 18px;
    border-radius: var(--radius-s);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text);
    font-weight: 600;
    white-space: nowrap;
  }

  .target small {
    font-weight: 500;
    color: var(--text-muted);
  }

  .target.active {
    background: color-mix(in srgb, var(--label-color) 18%, var(--surface));
  }

  .target.hover {
    background: color-mix(in srgb, var(--accent) 55%, var(--surface));
    color: var(--accent-contrast);
  }

  .target.hover small {
    color: inherit;
  }

  .gap {
    color: var(--label-color);
    opacity: 0.7;
  }

</style>

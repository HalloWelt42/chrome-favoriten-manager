<script lang="ts">
  /**
   * Treffer der Suche aus allen Gruppen als Liste; Tippen öffnet, langes Drücken zeigt das Blatt.
   * Viele Treffer laden beim Rollen nach.
   */
  import { t } from '../i18n';
  import { app } from '../newtab/state.svelte';
  import FavoriteRow from './FavoriteRow.svelte';

  const CHUNK = 80;
  let shown = $state(CHUNK);
  let sentinel: HTMLDivElement | undefined = $state();

  $effect(() => {
    void app.query;
    shown = CHUNK;
  });

  $effect(() => {
    if (!sentinel) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) shown += CHUNK;
    }, { rootMargin: '600px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });
</script>

<p class="count">{t('mobileHits', app.searchHits.length)}</p>
{#each app.searchHits.slice(0, shown) as hit (hit.favorite.id)}
  <FavoriteRow favorite={hit.favorite} group={hit.group} query={app.query} />
{:else}
  <p class="empty">{t('searchNoResults')}</p>
{/each}
<div bind:this={sentinel}></div>

<style>
  .count {
    margin: 4px 4px 10px;
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  .empty {
    margin: 40px 16px;
    text-align: center;
    color: var(--text-muted);
  }
</style>

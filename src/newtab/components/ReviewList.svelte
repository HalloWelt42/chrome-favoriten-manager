<script lang="ts">
  /**
   * Inhalt der Rückfrage bei großen Schüben: Satz, Reiter Neu, Geändert, Entfernt und die
   * Liste der betroffenen Favoriten und Gruppen. Browser-Dialog und Telefonseite teilen ihn.
   */
  import { formatNumber, t, type MessageKey } from '../../i18n';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { reviewSize, type ReviewItem, type SyncReview } from '../../sync/review';

  interface Props {
    review: SyncReview;
  }

  let { review }: Props = $props();

  type Part = 'added' | 'changed' | 'removed';
  const PARTS: { part: Part; label: MessageKey; icon: string }[] = [
    { part: 'added', label: 'reviewAdded', icon: 'fa-solid fa-plus' },
    { part: 'changed', label: 'reviewChanged', icon: 'fa-solid fa-pen' },
    { part: 'removed', label: 'reviewRemoved', icon: 'fa-regular fa-trash-can' }
  ];
  /** Mehr zeigt eine Liste nicht auf einmal; der Rest steht als Zahl darunter. */
  const LIMIT = 200;

  const shown = $derived(PARTS.filter((p) => review[p.part].length > 0));
  let chosen = $state<Part | null>(null);
  const part = $derived(chosen && review[chosen].length > 0 ? chosen : (shown[0]?.part ?? 'added'));
  const items = $derived<ReviewItem[]>(review[part]);
</script>

<p class="intro">{t('reviewIntro', formatNumber(reviewSize(review)))}</p>

<div class="tabs" role="tablist">
  {#each shown as p (p.part)}
    <button type="button" role="tab" aria-selected={p.part === part} class:on={p.part === part} onclick={() => (chosen = p.part)}>
      <i class={p.icon} aria-hidden="true"></i>{t(p.label)} <em>{formatNumber(review[p.part].length)}</em>
    </button>
  {/each}
</div>

<ul class="list">
  {#each items.slice(0, LIMIT) as item (item.kind + item.id)}
    <li>
      {#if item.kind === 'group'}
        <span class="thumb group" style:background={item.color}>{item.icon}</span>
      {:else}
        <span class="thumb"><FavIcon iconRef={null} name={item.name} seed={item.detail} /></span>
      {/if}
      <b>{item.name}</b>
      {#if item.detail}<small>{item.detail}</small>{/if}
    </li>
  {/each}
  {#if items.length > LIMIT}
    <li class="more">{t('reviewMore', formatNumber(items.length - LIMIT))}</li>
  {/if}
</ul>

{#if review.removed.length > 0}
  <p class="hint"><i class="fa-regular fa-trash-can" aria-hidden="true"></i>{t('reviewTrashHint')}</p>
{/if}

<style>
  .intro {
    margin: 0;
    color: var(--text-muted);
    line-height: 1.4;
  }

  .tabs {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: var(--radius-s);
    background: var(--surface);
  }

  .tabs button {
    flex: 1;
    min-width: 0;
    min-height: 38px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: none;
    border-radius: calc(var(--radius-s) - 2px);
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-weight: 600;
    white-space: nowrap;
  }

  .tabs button.on {
    background: var(--surface-select);
    color: var(--text);
  }

  .tabs em {
    font-style: normal;
    font-variant-numeric: tabular-nums;
    color: var(--text-faint);
  }

  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    grid-template-rows: auto auto;
    column-gap: 12px;
    align-items: center;
    padding: 7px 4px;
    border-bottom: 1px solid var(--line);
  }

  li .thumb {
    grid-row: span 2;
    width: 34px;
    height: 34px;
    --fav-icon-size: 34px;
  }

  .thumb.group {
    display: grid;
    place-items: center;
    border-radius: var(--radius-s);
    font-size: 18px;
  }

  li b {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  li b:last-child {
    grid-row: span 2;
  }

  li small {
    color: var(--text-faint);
    font-size: var(--fs-small);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  li.more {
    display: block;
    padding-left: 50px;
    border: none;
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  .hint {
    margin: 0;
    display: flex;
    gap: 8px;
    align-items: baseline;
    color: var(--text-faint);
    font-size: var(--fs-small);
  }
</style>

<script lang="ts">
  /** Leiste unten: Start, Bibliothek, Mehr. Aufräumen gibt es nur im Browser. */
  import { t } from '../i18n';
  import { app } from '../newtab/state.svelte';
  import { mobile } from './ui.svelte';

  interface Props {
    tab: 'start' | 'library' | 'more';
  }

  let { tab }: Props = $props();

  function go(next: Props['tab']): void {
    mobile.arranging = false;
    mobile.page = null;
    mobile.more = next === 'more';
    if (next === 'start' && app.view.kind === 'library') app.returnToGroup();
    else if (next === 'start') app.searchText = '';
    if (next === 'library') app.selectLibrary();
  }
</script>

<nav class="bar" data-rahmen="fuss">
  <button type="button" class:active={tab === 'start'} data-tab="start" onclick={() => go('start')}><i class="fa-solid fa-table-cells-large" aria-hidden="true"></i>{t('mobileStart')}</button>
  <button type="button" class:active={tab === 'library'} data-tab="library" onclick={() => go('library')}><i class="fa-solid fa-list" aria-hidden="true"></i>{t('library')}</button>
  <button type="button" class:active={tab === 'more'} data-tab="more" onclick={() => go('more')}><i class="fa-solid fa-ellipsis" aria-hidden="true"></i>{t('mobileMore')}</button>
</nav>

<style>
  .bar {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    /* Höhe und Lage ganz unten kommen vom Rahmen des Appkerns (data-rahmen="fuss"). */
    align-items: center;
    padding-inline: 8px;
    border-top: 1px solid var(--line);
    background: var(--panel);
    backdrop-filter: var(--glass-panel);
  }

  button {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 3px;
    height: 48px;
    padding: 0 2px;
    border: none;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-faint);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  button i {
    font-size: 19px;
  }

  button.active {
    background: var(--surface-select);
    color: var(--text);
  }
</style>

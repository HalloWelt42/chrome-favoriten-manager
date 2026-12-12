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
  /* Reiter wie in den Appkern-Apps (.mobil .t-reiter): ohne Kästen und ohne Rand, der gewählte nur in der Akzentfarbe.
     Höhe und Lage ganz unten kommen vom Rahmen (data-rahmen="fuss"). */
  .bar {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    background: var(--panel);
    backdrop-filter: var(--glass-panel);
  }

  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-faint);
    font: inherit;
    font-size: 12px;
    white-space: nowrap;
  }

  button i {
    font-size: 21px;
  }

  button.active {
    color: var(--accent);
    font-weight: 600;
  }
</style>

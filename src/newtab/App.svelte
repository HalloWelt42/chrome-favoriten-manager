<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../i18n';
  import ContextMenu from '../ui/ContextMenu.svelte';
  import { menu } from '../ui/menu.svelte';
  import ToastHost from '../ui/ToastHost.svelte';
  import AccessHint from './components/AccessHint.svelte';
  import { siteAccessAvailable } from '../icons/permissions';
  import Background from './components/Background.svelte';
  import CleanupView from './components/CleanupView.svelte';
  import DialogHost from './components/DialogHost.svelte';
  import FavoriteGrid from './components/FavoriteGrid.svelte';
  import HeaderTools from './components/HeaderTools.svelte';
  import LibraryView from './components/LibraryView.svelte';
  import PageNav from './components/PageNav.svelte';
  import SearchBox from './components/SearchBox.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import SettingsPanel from './settings/SettingsPanel.svelte';
  import { useKeyboard } from './keyboard';
  import { app } from './state.svelte';
  import { useAppearance } from './appearance.svelte';

  useAppearance();

  let failed = $state(false);

  onMount(() => {
    app.init().catch((error: unknown) => {
      console.warn('[FavGrid]', error);
      failed = true;
    });
    return useKeyboard();
  });

</script>

{#if app.library}
  <Background />
  <div class="app" class:with-panel={app.settingsOpen}>
    <Sidebar />
    <div class="main">
      <header class="top">
        <SearchBox />
        <HeaderTools />
      </header>
      {#if siteAccessAvailable && !app.siteAccess && app.settings.icons.autoDetect}<AccessHint />{/if}
      {#if app.showsGrid}
        <main class="stage" aria-label={t('gridLabel')}>
          <FavoriteGrid />
        </main>
        <footer class="pagebar"><PageNav /></footer>
      {:else if app.view.kind === 'library'}
        <LibraryView />
      {:else}
        <CleanupView />
      {/if}
    </div>
  </div>
  {#if app.settingsOpen}<SettingsPanel />{/if}
  <DialogHost />
{:else if failed}
  <div class="failed">
    <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
    <p>{t('errorLoading')}</p>
  </div>
{/if}
<ContextMenu />
<ToastHost />

<svelte:window onscroll={() => menu.close()} />

<style>
  .app {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    height: 100vh;
  }

  .main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    padding: 0 24px 0 32px;
    transition: padding-right var(--t-med);
  }

  .app.with-panel .main {
    padding-right: min(480px, 45vw);
  }

  .top {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    flex: none;
    height: var(--top-height);
  }

  .pagebar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 76px;
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .failed {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    height: 100vh;
    color: var(--text-muted);
    font-size: var(--fs-large);
  }

  .failed i {
    color: var(--warning);
    font-size: 40px;
  }
</style>

<script lang="ts">
  /**
   * FavGrid am Telefon: eigene Oberfläche, angelehnt an eine App (Entwurf 02). Dieselben Daten,
   * Befehle und derselbe Sync wie im Browser; nur Anordnung und Bedienung sind fürs Telefon.
   */
  // Kopf, Fußleiste, sichere Ränder und App-Höhe am Telefon: die eine Wahrheit aus dem Appkern (Hausregel).
  import 'appkern-oberflaeche/rahmen.css';
  import { onMount, type Snippet } from 'svelte';
  import { t } from '../i18n';
  import { useAppearance } from '../newtab/appearance.svelte';
  import Background from '../newtab/components/Background.svelte';
  import DialogHost from '../newtab/components/DialogHost.svelte';
  import { app } from '../newtab/state.svelte';
  import ToastHost from '../ui/ToastHost.svelte';
  import ActionsSheet from './ActionsSheet.svelte';
  import BottomBar from './BottomBar.svelte';
  import { drag } from './drag.svelte';
  import EditPage from './EditPage.svelte';
  import ReviewPage from './ReviewPage.svelte';
  import FavoriteSheet from './FavoriteSheet.svelte';
  import GroupsSheet from './GroupsSheet.svelte';
  import Header from './Header.svelte';
  import LibraryPage from './LibraryPage.svelte';
  import MorePage from './MorePage.svelte';
  import StartView from './StartView.svelte';
  import { mobile } from './ui.svelte';

  interface Props {
    /** Band unter dem Kopf, etwa eine neue Fassung der Webseite (nur die Webseite setzt es). */
    band?: Snippet;
  }

  let { band }: Props = $props();

  useAppearance();

  let failed = $state(false);

  const tab = $derived(mobile.more ? 'more' : app.view.kind === 'library' ? 'library' : 'start');
  const edit = $derived(app.dialog?.kind === 'favorite' ? app.dialog : null);

  onMount(() => {
    app.init().catch((error: unknown) => {
      console.warn('[FavGrid]', error);
      failed = true;
    });
    const root = document.documentElement;
    root.style.setProperty('--toast-bottom', 'calc(var(--rahmen-fuss) + 12px)');
    return () => root.style.removeProperty('--toast-bottom');
  });

  // Aufräumen gibt es nur im Browser; kommt die Ansicht von dort, zeigt das Telefon den Start.
  $effect(() => {
    if (app.library && app.view.kind === 'cleanup') app.returnToGroup();
  });

  // Anordnen endet, sobald es nicht mehr geht (Suche, andere Sortierung, automatische Gruppe).
  $effect(() => {
    if (mobile.arranging && (!drag.available || tab !== 'start')) mobile.arranging = false;
  });
</script>

{#if app.library}
  <Background />
  <div class="frame" data-rahmen="app">
    <Header {tab} />
    {@render band?.()}
    <main class="body" data-rahmen="inhalt">
      {#if tab === 'start'}
        <StartView />
      {:else if tab === 'library'}
        <LibraryPage />
      {:else}
        <MorePage />
      {/if}
    </main>
    {#if mobile.arranging}
      <div class="arranging" data-rahmen="fuss">
        <span>{t('mobileArrangeDrop')}</span>
        <button type="button" onclick={() => (mobile.arranging = false)}>{t('mobileDone')}</button>
      </div>
    {:else}
      <BottomBar {tab} />
    {/if}
  </div>

  {#if mobile.sheet?.kind === 'groups'}
    <GroupsSheet />
  {:else if mobile.sheet?.kind === 'favorite'}
    <FavoriteSheet favoriteId={mobile.sheet.favoriteId} />
  {:else if mobile.sheet?.kind === 'actions'}
    <ActionsSheet title={mobile.sheet.title} items={mobile.sheet.items} />
  {/if}

  {#key edit}
    {@const page = edit}
    {#if page}
      <EditPage favoriteId={page.favoriteId} groupId={page.groupId} index={page.index} focusIcons={page.focusIcons} />
    {/if}
  {/key}
  {#if app.dialog?.kind === 'syncReview'}
    <ReviewPage />
  {/if}
  <DialogHost exclude={['favorite', 'syncReview']} />
{:else if failed}
  <div class="failed">
    <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
    <p>{t('errorLoading')}</p>
  </div>
{/if}
<ToastHost />

<style>
  /* Lage, Höhe und sichere Ränder setzt der Rahmen (data-rahmen="app"); hier nur die Ebene über dem Hintergrund. */
  .frame {
    z-index: 1;
  }

  .body {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr);
  }

  .arranging {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding-inline: var(--rahmen-rand);
    background: var(--panel);
    backdrop-filter: var(--glass-panel);
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .arranging button {
    min-height: 44px;
    padding: 0 18px;
    border: none;
    border-radius: var(--radius-s);
    background: var(--accent);
    color: var(--accent-contrast);
    font: inherit;
    font-weight: 700;
  }

  .failed {
    display: grid;
    place-items: center;
    height: 100dvh;
    color: var(--text-muted);
  }
</style>

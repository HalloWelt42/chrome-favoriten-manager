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

  // Papierkorb und Sicherungsstände sind am Telefon Seiten unter Mehr, keine Dialoge (auch wenn sie von anderswo
  // geöffnet werden, etwa aus einer Meldung).
  $effect(() => {
    const kind = app.dialog?.kind;
    if (kind !== 'trash' && kind !== 'snapshots') return;
    app.closeDialog();
    mobile.more = true;
    mobile.page = kind;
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
  /* Höhe der App am iPhone (HELF-488, am Gerät gemessen 12.12.2026, Schirm 375 x 812, Statusleiste "default"): Die
     Web-App vom Home-Bildschirm zeichnet immer ab der Oberkante des Schirms (sicherer Rand oben 51), ihr Fenster ist
     aber von Start zu Start verschieden hoch, mal 812, mal nur 761 (Schirm minus Statusleiste). 100%, 100dvh und
     position: fixed, inset 0 folgen dem Fenster, die Fußleiste stand dann 51 über der Unterkante. Gleich bleibt nur
     100vh (812). In Safari selbst wäre 100vh höher als die sichtbare Fläche (Leisten), dort gilt 100dvh.
     --rahmen-hoehe ist die eine Wahrheit für die Höhe; feste Ebenen (Blätter, Dialoge, Hintergrund) messen ihre
     Unterkante am Fenster und reichen um --rahmen-unten (0 oder -51) weiter hinunter. Der Kopf behält den sicheren
     Rand oben aus dem Rahmen. */
  :global(:root:has([data-rahmen='app'])) {
    --rahmen-hoehe: 100dvh;
    --rahmen-unten: calc(100dvh - var(--rahmen-hoehe));
    overflow: clip;
  }

  @media (display-mode: standalone) {
    :global(:root:has([data-rahmen='app'])) {
      --rahmen-hoehe: 100vh;
    }
  }

  :global(:root:has([data-rahmen='app']) body) {
    height: var(--rahmen-hoehe);
    overflow: clip;
  }

  :global(:root:has([data-rahmen='app']) #app) {
    height: 100%;
  }

  .frame[data-rahmen='app'] {
    position: relative;
    inset: auto;
    z-index: 1;
    height: 100%;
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
    background: var(--bar);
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
    height: var(--rahmen-hoehe, 100dvh);
    color: var(--text-muted);
  }
</style>

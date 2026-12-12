<script lang="ts">
  /**
   * FavGrid als Webseite: startet sofort mit den Favoriten in diesem Gerät, wie die Erweiterung.
   * Sync ist freiwillig und läuft nur mit dem Server, der die Seite ausliefert (Einrichtung unter
   * Sync: neuer Tresor oder Code eines anderen Geräts). Schmale Fenster (Telefon) bekommen die
   * eigene Telefon-Oberfläche, breite dieselbe wie der Browser.
   */
  import { MediaQuery } from 'svelte/reactivity';
  import MobileApp from '../mobile/MobileApp.svelte';
  import { MOBILE_QUERY } from '../mobile/mobile';
  import App from '../newtab/App.svelte';
  import { syncView } from '../newtab/syncState.svelte';
  import { t } from '../i18n';
  import { fassung } from './fassung.svelte';
  import { startMessung } from './messung';
  import { startSyncLoop } from './syncLoop';

  const phone = new MediaQuery(MOBILE_QUERY);

  syncView.start();
  fassung.start();
  startMessung(); // vorübergehend, HELF-488

  $effect(() => {
    if (syncView.connection) startSyncLoop();
  });
</script>

{#if syncView.loaded}
  {#if phone.current}
    <MobileApp>
      {#snippet band()}
        {#if fassung.neu}
          <div class="band" role="status">
            <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            <span>{t('versionNew')}</span>
            <button type="button" aria-label={t('versionReloadNow')} title={t('versionReloadNow')} onclick={() => fassung.reload()}>
              <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            </button>
          </div>
        {/if}
      {/snippet}
    </MobileApp>
  {:else}
    <App />
  {/if}
{/if}

<style>
  /* Band wie .mobil .t-band in den Appkern-Apps. */
  .band {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 var(--rahmen-rand) 10px;
    padding: 6px 6px 6px 14px;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--warning) 16%, var(--surface-solid));
    color: var(--warning);
    font-size: 14px;
  }

  .band span {
    flex: 1;
  }

  .band button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
  }
</style>

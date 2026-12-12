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
  import { startSyncLoop } from './syncLoop';

  const phone = new MediaQuery(MOBILE_QUERY);

  syncView.start();

  $effect(() => {
    if (syncView.connection) startSyncLoop();
  });
</script>

{#if syncView.loaded}
  {#if phone.current}<MobileApp />{:else}<App />{/if}
{/if}

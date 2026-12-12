<script lang="ts">
  /**
   * FavGrid als Webseite: ohne Verbindung zum Tresor erst der Beitritt, danach die Oberfläche.
   * Schmale Fenster (Telefon) bekommen die eigene Telefon-Oberfläche, breite dieselbe wie der
   * Browser. Trennt man das Gerät, kommt wieder der Beitritt.
   */
  import { MediaQuery } from 'svelte/reactivity';
  import MobileApp from '../mobile/MobileApp.svelte';
  import { MOBILE_QUERY } from '../mobile/mobile';
  import App from '../newtab/App.svelte';
  import { syncView } from '../newtab/syncState.svelte';
  import JoinScreen from './JoinScreen.svelte';
  import { startSyncLoop } from './syncLoop';

  /** Während des Beitritts bleibt die Beitrittsseite stehen, bis der erste Abgleich durch ist. */
  let joining = $state(false);
  const phone = new MediaQuery(MOBILE_QUERY);

  syncView.start();

  $effect(() => {
    if (syncView.connection && !joining) startSyncLoop();
  });
</script>

{#if syncView.loaded}
  {#if syncView.connection && !joining}
    {#if phone.current}<MobileApp />{:else}<App />{/if}
  {:else}
    <JoinScreen onjoining={(active) => (joining = active)} />
  {/if}
{/if}

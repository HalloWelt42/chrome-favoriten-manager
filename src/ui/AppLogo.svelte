<script lang="ts">
  /** Marke von FavGrid: die flache Fassung des Symbols (symbole/symbol-klein.svg), gleich in Erweiterung und Webseite. */
  import logo from '../../symbole/symbol-klein.svg';

  let { size = 30 }: { size?: number } = $props();
</script>

<img class="app-logo" src={logo} alt="" width={size} height={size} />

<style>
  .app-logo {
    flex: none;
    display: block;
  }
</style>

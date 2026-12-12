<script lang="ts">
  /**
   * Leerer Platz mit der Form einer Kachel: als Lücke beim Ziehen sichtbar, als Füller
   * unsichtbar. Füller halten das Raster auf jeder Seite gleich groß, damit beim Blättern
   * keine Kachel springt.
   */
  import { app } from '../state.svelte';

  interface Props {
    kind: 'slot' | 'filler';
  }

  let { kind }: Props = $props();
  const labels = $derived(app.settings.labels);
</script>

<div class="frame {kind}" class:label-above={labels.position === 'above'} aria-hidden="true">
  <span class="icon"></span>
  {#if labels.show}<span class="label">&nbsp;</span>{/if}
</div>

<style>
  .frame {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: var(--icon-size);
  }

  .frame.label-above {
    flex-direction: column-reverse;
  }

  .icon {
    width: var(--icon-size);
    height: var(--icon-size);
    border-radius: var(--tile-radius);
  }

  .slot .icon {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .filler {
    visibility: hidden;
  }

  .label {
    font-family: var(--label-font);
    font-size: var(--label-size);
    font-weight: var(--label-weight);
    white-space: nowrap;
  }
</style>

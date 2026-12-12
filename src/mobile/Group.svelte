<script lang="ts">
  /**
   * Gruppe am Telefon wie in den Appkern-Apps: Überschrift in Versalien (.t-gruppe) und darunter eine Fläche mit den
   * Zeilen (.t-liste). Kein Rand, kein Glas, kein Innenrand; die Zeilen trennt eine Linie.
   */
  import type { Snippet } from 'svelte';

  interface Props {
    title?: string;
    children: Snippet;
  }

  let { title, children }: Props = $props();
</script>

{#if title}<h3 class="gruppe">{title}</h3>{/if}
<section class="liste" class:ohne-titel={!title}>{@render children()}</section>

<style>
  .gruppe {
    margin: 0;
    padding: 16px 4px 6px;
    color: var(--text-faint);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  /* Ohne Überschrift hält die Gruppe trotzdem Abstand nach oben. */
  .ohne-titel {
    margin-top: 12px;
  }

  .liste {
    overflow: hidden;
    border-radius: var(--radius-m);
    background: var(--surface-solid);
  }
</style>

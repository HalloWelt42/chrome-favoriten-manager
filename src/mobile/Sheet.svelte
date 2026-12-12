<script lang="ts">
  /**
   * Blatt von unten: Schleier dahinter, Griff oben. Tippen auf den Schleier, Escape oder
   * Herunterziehen am Griff schließt es.
   */
  import type { Snippet } from 'svelte';
  import { t } from '../i18n';

  interface Props {
    title?: string;
    onclose: () => void;
    children: Snippet;
    action?: Snippet;
  }

  let { title, onclose, children, action }: Props = $props();
  let pullStart: number | null = null;
  let pull = $state(0);

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') onclose();
  }

  function down(event: PointerEvent): void {
    pullStart = event.clientY;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent): void {
    if (pullStart !== null) pull = Math.max(0, event.clientY - pullStart);
  }

  function up(): void {
    if (pull > 80) onclose();
    pull = 0;
    pullStart = null;
  }
</script>

<svelte:window {onkeydown} />

<button type="button" class="scrim" aria-label={t('close')} onclick={onclose}></button>
<div class="sheet" role="dialog" aria-modal="true" aria-label={title} style:transform={pull ? `translateY(${pull}px)` : null}>
  <div class="grip" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} aria-hidden="true"><span></span></div>
  {#if title}
    <h3>{title}{#if action}<span class="action">{@render action()}</span>{/if}</h3>
  {/if}
  <div class="body">{@render children()}</div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0 0 var(--rahmen-unten, 0);
    z-index: 70;
    border: none;
    background: rgba(0, 0, 0, 0.45);
    animation: fade var(--t-med);
  }

  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: var(--rahmen-unten, 0);
    z-index: 71;
    display: flex;
    flex-direction: column;
    max-height: calc(var(--rahmen-hoehe, 100dvh) - 56px - var(--rahmen-sicher-oben));
    padding: 0 12px 16px;
    border-top: 1px solid var(--line);
    border-radius: 14px 14px 0 0;
    /* Deckender als die Glasfläche: bleibt lesbar, auch wo die Unschärfe fehlt. */
    background: color-mix(in srgb, var(--surface-solid) 88%, transparent);
    backdrop-filter: var(--glass-panel);
    box-shadow: var(--shadow);
    animation: rise var(--t-med);
  }

  .grip {
    display: grid;
    place-items: center;
    height: 24px;
    touch-action: none;
  }

  .grip span {
    width: 40px;
    height: 5px;
    border-radius: 3px;
    background: var(--surface-select);
  }

  h3 {
    display: flex;
    align-items: center;
    min-height: 36px;
    margin: 0 4px 4px;
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .action {
    margin-left: auto;
  }

  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  @keyframes rise {
    from {
      transform: translateY(40%);
      opacity: 0;
    }
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>

<script lang="ts">
  /**
   * Eine Zeile in Blättern und Listen (wie .mobil .t-zeile): Symbol, Name mit Detailzeile, Wert rechts. Mit onclick ist
   * die ganze Zeile ein Knopf; ohne trägt sie nur Angaben und darf eigene Knöpfe rechts haben (trailing).
   */
  import type { Snippet } from 'svelte';

  interface Props {
    icon?: string;
    emoji?: string;
    label: string;
    /** Detailzeile unter dem Namen, klein und gedämpft. */
    meta?: string;
    value?: string;
    active?: boolean;
    /** Wartet auf den Nutzer (gelb hinterlegt). */
    notice?: boolean;
    danger?: boolean;
    disabled?: boolean;
    chevron?: boolean;
    title?: string;
    group?: string;
    onclick?: () => void;
    /** Eigenes Symbol links statt icon oder emoji, etwa das Bild eines Favoriten. */
    leading?: Snippet;
    trailing?: Snippet;
  }

  let { icon, emoji, label, meta, value, active = false, notice = false, danger = false, disabled = false, chevron = false, title, group, onclick, leading, trailing }: Props = $props();
</script>

<svelte:element
  this={onclick ? 'button' : 'div'}
  type={onclick ? 'button' : undefined}
  class="row"
  class:active
  class:notice
  class:danger
  disabled={onclick ? disabled : undefined}
  {title}
  data-group={group}
  role={onclick ? undefined : 'group'}
  {onclick}
>
  <span class="symbol">
    {#if leading}{@render leading()}{:else if emoji}<span class="emoji">{emoji}</span>{:else if icon}<i class={icon} aria-hidden="true"></i>{/if}
  </span>
  <span class="text">
    <span class="label">{label}</span>
    {#if meta}<small class="meta">{meta}</small>{/if}
  </span>
  <span class="value">
    {#if value}{value}{/if}
    {#if trailing}{@render trailing()}{/if}
    {#if chevron}<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>{/if}
  </span>
</svelte:element>

<style>
  /* Zeile wie in den Appkern-Apps (.mobil .t-zeile); in einer Liste trennt eine Linie die Zeilen. */
  .row {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 52px;
    padding: 8px 12px;
    border: none;
    border-radius: 0;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  button.row:active:not(:disabled) {
    background: var(--surface-hover);
  }

  .row.active {
    background: var(--surface-select);
    color: var(--text);
    font-weight: 600;
  }

  .row.notice {
    background: color-mix(in srgb, var(--warning) 14%, transparent);
    color: var(--text);
    font-weight: 600;
  }

  .row.notice .symbol {
    color: var(--warning);
  }

  .row.danger,
  .row.danger i {
    color: var(--danger);
  }

  button.row:disabled {
    opacity: 0.45;
  }

  :global(.row + .row) {
    border-top: 1px solid var(--line);
  }

  .symbol {
    display: grid;
    place-items: center;
    color: var(--text-faint);
    font-size: 20px;
  }

  .emoji {
    font-size: 20px;
  }

  .text {
    display: grid;
    min-width: 0;
  }

  .meta {
    margin-top: 2px;
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .value {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-variant-numeric: tabular-nums;
  }

  .value i {
    font-size: 13px;
  }
</style>

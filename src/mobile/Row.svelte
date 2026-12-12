<script lang="ts">
  /** Eine Zeile in Blättern und Listen: Symbol, Text, Wert rechts; ganze Zeile tippbar. */
  import type { Snippet } from 'svelte';

  interface Props {
    icon?: string;
    emoji?: string;
    label: string;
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
    trailing?: Snippet;
  }

  let { icon, emoji, label, value, active = false, notice = false, danger = false, disabled = false, chevron = false, title, group, onclick, trailing }: Props = $props();
</script>

<button type="button" class="row" class:active class:notice class:danger {disabled} {title} data-group={group} {onclick}>
  <span class="symbol">
    {#if emoji}<span class="emoji">{emoji}</span>{:else if icon}<i class={icon} aria-hidden="true"></i>{/if}
  </span>
  <span class="label">{label}</span>
  <span class="value">
    {#if value}{value}{/if}
    {#if trailing}{@render trailing()}{/if}
    {#if chevron}<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>{/if}
  </span>
</button>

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

  .row:active:not(:disabled) {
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

  .row:disabled {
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

<script lang="ts">
  /** Große Gruppe aufteilen: je gewählter Seite eine neue Gruppe; Namen lassen sich anpassen. */
  import { untrack } from 'svelte';
  import * as commands from '../../app/commands';
  import { splitSuggestions } from '../../domain/cleanup';
  import { formatNumber, t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { app } from '../state.svelte';

  interface Props {
    groupId: string;
  }

  let { groupId }: Props = $props();

  const group = untrack(() => app.groups.find((g) => g.id === groupId));
  const suggestions = untrack(() => splitSuggestions(app.library!, groupId));
  let names = $state<Record<string, string>>(Object.fromEntries(suggestions.map((s) => [s.site, s.site])));
  let chosen = $state(new Set<string>());
  let busy = $state(false);

  const parts = $derived(suggestions.filter((s) => chosen.has(s.site) && names[s.site]?.trim()));
  const moving = $derived(parts.reduce((n, p) => n + p.favorites.length, 0));

  function toggle(site: string): void {
    const next = new Set(chosen);
    if (next.has(site)) next.delete(site);
    else next.add(site);
    chosen = next;
  }

  async function apply(): Promise<void> {
    busy = true;
    const done = await app.run(() => commands.splitIntoGroups(parts.map((p) => ({ name: names[p.site]!, ids: p.favorites.map((f) => f.id) }))));
    busy = false;
    if (done !== undefined) {
      app.closeDialog();
      app.run(async () => done, t('toastSplit', formatNumber(done)));
    }
  }
</script>

<Dialog title={t('splitTitle', group ? `${group.icon} ${group.name}` : '')} icon="fa-solid fa-box-open" width="l" onclose={() => app.closeDialog()}>
  <p class="intro">{t('splitIntro')}</p>
  <ul class="list">
    {#each suggestions as part (part.site)}
      {@const on = chosen.has(part.site)}
      <li class="row" class:on>
        <button type="button" class="check" class:on role="checkbox" aria-checked={on} aria-label={part.site} onclick={() => toggle(part.site)}>
          {#if on}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
        </button>
        <input class="input" type="text" bind:value={names[part.site]} aria-label={part.site} disabled={!on} />
        <span class="count">{t('splitFavorites', formatNumber(part.favorites.length))}</span>
      </li>
    {/each}
  </ul>
  {#snippet footer()}
    <Button onclick={() => app.closeDialog()}>{t('cancel')}</Button>
    <Button variant="primary" icon="fa-solid fa-layer-group" {busy} disabled={parts.length === 0} title={t('splitFavorites', formatNumber(moving))} onclick={apply}>{parts.length === 1 ? t('splitApplyOne') : t('splitApply', formatNumber(parts.length))}</Button>
  {/snippet}
</Dialog>

<style>
  .intro {
    margin: 0 0 12px;
    color: var(--text-muted);
  }

  .list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 6px;
  }

  .row {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) 9em;
    align-items: center;
    gap: 12px;
  }

  .check {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: var(--line-strong);
    color: var(--accent-contrast);
    font-size: 12px;
  }

  .check:focus-visible {
    outline: none;
    background: color-mix(in srgb, var(--accent) 50%, var(--line-strong));
  }

  .check.on {
    background: var(--accent);
  }

  .row:not(.on) .input {
    opacity: 0.6;
  }

  .count {
    text-align: right;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>

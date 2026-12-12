<script lang="ts">
  /**
   * Adressen umziehen: je Ursprung mit nackter IP-Adresse eine neue Adresse eintragen. Vorschau
   * zeigt die Zahl der betroffenen Favoriten; Übernehmen legt vorher einen Sicherungsstand an.
   */
  import { untrack } from 'svelte';
  import * as commands from '../../app/commands';
  import { ipOrigins, parseOrigin } from '../../domain/cleanup';
  import { favoriteName } from '../../domain/views';
  import { formatNumber, t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { app } from '../state.svelte';

  // Feste Momentaufnahme, damit Zeilen beim Tippen nicht springen.
  const origins = untrack(() => ipOrigins(app.library!));
  let targets = $state<Record<string, string>>({});
  let busy = $state(false);

  const parsed = $derived(origins.map((o) => ({ ...o, input: targets[o.origin]?.trim() ?? '', to: parseOrigin(targets[o.origin] ?? '') })));
  const moves = $derived(parsed.filter((p) => p.to && p.to !== p.origin));
  const invalid = $derived(parsed.some((p) => p.input && !p.to));
  const count = $derived(moves.reduce((n, m) => n + m.favorites.length, 0));

  async function apply(): Promise<void> {
    busy = true;
    const done = await app.run(() => commands.moveOrigins(moves.map((m) => ({ from: m.origin, to: m.to! }))), undefined);
    busy = false;
    if (done !== undefined) {
      app.closeDialog();
      app.run(async () => done, t('toastOriginsMoved', formatNumber(done)));
    }
  }

  function examples(names: string[]): string {
    return names.slice(0, 2).join(', ');
  }
</script>

<Dialog title={t('moveOriginsTitle')} icon="fa-solid fa-house-signal" width="l" onclose={() => app.closeDialog()}>
  <p class="intro">{t('moveOriginsIntro')}</p>
  <div class="table">
    <span class="head">{t('moveOriginsFrom')}</span><span></span><span class="head">{t('moveOriginsTo')}</span>
    {#each parsed as row (row.origin)}
      <span class="from">
        <span class="mono">{row.origin}</span>
        <small>{t('moveOriginsCount', formatNumber(row.favorites.length), examples(row.favorites.map(favoriteName)))}</small>
      </span>
      <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
      <span class="to">
        <input class="input" type="text" spellcheck="false" autocomplete="off" placeholder="name.lan" aria-label={`${t('moveOriginsTo')}: ${row.origin}`} bind:value={targets[row.origin]} />
        {#if row.input && !row.to}<small class="error">{t('moveOriginsInvalid')}</small>{:else if row.to}<small class="mono ok">{row.to}</small>{/if}
      </span>
    {/each}
  </div>
  {#snippet footer()}
    <Button onclick={() => app.closeDialog()}>{t('cancel')}</Button>
    <Button variant="primary" icon="fa-solid fa-arrow-right" {busy} disabled={count === 0 || invalid} onclick={apply}>{t('moveOriginsApply', formatNumber(count))}</Button>
  {/snippet}
</Dialog>

<style>
  .intro {
    margin: 0 0 14px;
    color: var(--text-muted);
  }

  .table {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20px minmax(0, 1fr);
    align-items: start;
    gap: 10px 12px;
  }

  .head {
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .table > i {
    margin-top: 12px;
    color: var(--text-faint);
  }

  .from,
  .to {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .from small {
    color: var(--text-faint);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mono {
    font-family: ui-monospace, Menlo, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .from .mono {
    padding-top: 9px;
  }

  .error {
    color: var(--danger);
  }

  .ok {
    color: var(--text-faint);
    font-size: var(--fs-small);
  }
</style>

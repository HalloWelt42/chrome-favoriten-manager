<script lang="ts">
  /** Lange Namen kürzen: Vorschau mit alt und neu, Abgewählte bleiben unverändert. */
  import { untrack } from 'svelte';
  import * as commands from '../../app/commands';
  import { longNames } from '../../domain/cleanup';
  import { favoriteName } from '../../domain/views';
  import { formatNumber, t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { app } from '../state.svelte';

  const changes = untrack(() => longNames(app.library!));
  let skipped = $state(new Set<string>());
  let busy = $state(false);

  const chosen = $derived(changes.filter((c) => !skipped.has(c.favorite.id)));

  function toggle(id: string): void {
    const next = new Set(skipped);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    skipped = next;
  }

  async function apply(): Promise<void> {
    busy = true;
    const done = await app.run(() => commands.renameFavorites(chosen.map((c) => ({ id: c.favorite.id, alias: c.name }))));
    busy = false;
    if (done !== undefined) {
      app.closeDialog();
      app.run(async () => done, t('toastNamesShortened', formatNumber(done)));
    }
  }
</script>

<Dialog title={t('shortNamesTitle')} icon="fa-solid fa-text-width" width="l" onclose={() => app.closeDialog()}>
  <p class="intro">{t('shortNamesIntro')}</p>
  <ul class="list">
    {#each changes as change (change.favorite.id)}
      {@const on = !skipped.has(change.favorite.id)}
      <li>
        <button type="button" class="row" class:on role="checkbox" aria-checked={on} onclick={() => toggle(change.favorite.id)}>
          <span class="check">{#if on}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}</span>
          <span class="thumb"><FavIcon iconRef={change.favorite.icon.ref} name={favoriteName(change.favorite)} seed={change.favorite.url} /></span>
          <span class="old" title={favoriteName(change.favorite)}>{favoriteName(change.favorite)}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          <b class="new">{change.name}</b>
        </button>
      </li>
    {/each}
  </ul>
  {#snippet footer()}
    <Button onclick={() => app.closeDialog()}>{t('cancel')}</Button>
    <Button variant="primary" icon="fa-solid fa-text-width" {busy} disabled={chosen.length === 0} onclick={apply}>{t('shortNamesApply', formatNumber(chosen.length))}</Button>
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
    gap: 2px;
  }

  .row {
    display: grid;
    grid-template-columns: 20px 22px minmax(0, 1.4fr) 16px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 40px;
    padding: 0 10px;
    border: none;
    border-radius: var(--radius-s);
    background: none;
    text-align: left;
    color: var(--text-muted);
  }

  .row:focus-visible {
    outline: none;
  }

  .row:hover,
  .row:focus-visible {
    background: var(--surface-hover);
  }

  .row.on .new {
    color: var(--text);
  }

  .row:not(.on) .new {
    text-decoration: line-through;
    color: var(--text-faint);
  }

  .check {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 5px;
    background: var(--line-strong);
    color: var(--accent-contrast);
    font-size: 11px;
  }

  .row.on .check {
    background: var(--accent);
  }

  .thumb {
    display: flex;
    width: 22px;
    height: 22px;
    --fav-icon-size: 22px;
  }

  .old,
  .new {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .old {
    color: var(--text-faint);
  }
</style>

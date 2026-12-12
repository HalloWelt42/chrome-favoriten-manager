<script lang="ts">
  /**
   * Blatt nach langem Drücken auf eine Kachel: Vorschau, vier schnelle Befehle und die übrigen
   * als Zeilen. Dieselben Befehle wie im Kontextmenü des Browsers.
   */
  import * as commands from '../app/commands';
  import { favoriteName } from '../domain/views';
  import { t } from '../i18n';
  import { copyUrl, editFavorite, moveMenu } from '../newtab/menus';
  import { hostOf } from '../newtab/syncState.svelte';
  import { app } from '../newtab/state.svelte';
  import FavIcon from '../ui/FavIcon.svelte';
  import { drag } from './drag.svelte';
  import Row from './Row.svelte';
  import Sheet from './Sheet.svelte';
  import { mobile } from './ui.svelte';

  interface Props {
    favoriteId: string;
  }

  let { favoriteId }: Props = $props();
  // Fest beim Öffnen: Befehle laufen nach dem Schließen, wenn das Blatt schon leer ist.
  // svelte-ignore state_referenced_locally
  const id = favoriteId;
  const fav = $derived(app.library?.favorites.find((f) => f.id === id));
  const name = $derived(fav ? favoriteName(fav) : '');
  const group = $derived(fav ? app.groups.find((g) => g.id === fav.groupId) : undefined);
  const canShare = typeof navigator.share === 'function';
  const canArrange = $derived(drag.available && fav?.groupId === app.currentGroup?.id);

  // Anderswo gelöscht: Blatt schließen.
  $effect(() => {
    if (!fav) mobile.closeSheet();
  });

  function close(): void {
    mobile.closeSheet();
  }

  function act(run: () => unknown): void {
    close();
    void run();
  }
</script>

{#if fav}
  <Sheet onclose={close}>
    <div class="preview">
      <span class="icon"><FavIcon iconRef={fav.icon.ref} {name} seed={fav.url} rounded={app.settings.grid.imageRadius} /></span>
      <span class="text">
        <b>{name}</b>
        <small>{hostOf(fav.url)}{#if group} · {group.icon} {group.name}{/if}</small>
      </span>
    </div>

    <div class="quick">
      <a href={fav.url} target="_blank" rel="noopener noreferrer" onclick={() => act(() => app.noteOpenedOutside(fav))}><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>{t('mobileOpen')}</a>
      <button type="button" onclick={() => act(() => copyUrl(fav.url))}><i class="fa-regular fa-copy" aria-hidden="true"></i>{t('mobileCopy')}</button>
      <button type="button" onclick={() => act(() => editFavorite(fav))}><i class="fa-solid fa-pen" aria-hidden="true"></i>{t('menuEdit')}</button>
      {#if canShare}
        <button type="button" onclick={() => act(() => navigator.share({ title: name, url: fav.url }).catch(() => {}))}><i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i>{t('mobileShare')}</button>
      {/if}
    </div>

    <Row icon="fa-regular fa-image" label={t('menuChooseIcon')} onclick={() => act(() => editFavorite(fav, true))} />
    {#if app.groups.length > 1}
      <Row icon="fa-solid fa-folder-open" label={t('menuMoveTo')} chevron onclick={() => mobile.openSheet({ kind: 'actions', title: t('menuMoveTo'), items: moveMenu(fav) })} />
    {/if}
    {#if canArrange}
      <Row icon="fa-solid fa-arrows-up-down-left-right" label={t('mobileArrange')} onclick={() => act(() => (mobile.arranging = true))} />
    {/if}
    {#if fav.archivedAt === null}
      <Row icon="fa-solid fa-box-archive" label={t('menuArchive')} onclick={() => act(() => app.run(() => commands.archiveFavorites([fav.id]), t('toastArchived', name)))} />
    {:else}
      <Row icon="fa-solid fa-box-open" label={t('menuUnarchive')} onclick={() => act(() => app.run(() => commands.unarchiveFavorites([fav.id]), t('toastUnarchived', name)))} />
    {/if}
    <Row icon="fa-solid fa-circle-info" label={t('menuInfo')} onclick={() => act(() => (app.dialog = { kind: 'info', favoriteId: fav.id }))} />
    <Row icon="fa-regular fa-trash-can" label={t('menuTrash')} danger onclick={() => act(() => app.trashFavorites([fav.id]))} />
  </Sheet>
{/if}

<style>
  .preview {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    padding: 4px 8px 14px;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    padding: 9px;
    border-radius: var(--tile-radius);
    background: var(--tile-bg);
    --fav-icon-size: 34px;
  }

  .text {
    display: grid;
    min-width: 0;
  }

  .text b,
  .text small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text small {
    color: var(--text-faint);
  }

  .quick {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 8px;
  }

  .quick button,
  .quick a {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 12px 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-small);
    text-decoration: none;
  }

  .quick i {
    font-size: 18px;
    color: var(--text-muted);
  }
</style>

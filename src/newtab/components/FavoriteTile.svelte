<script lang="ts">
  /**
   * Eine Kachel. Klick öffnet, Mittelklick öffnet im Hintergrund, Rechtsklick zeigt das Menü.
   * Beim Überfahren erscheinen Bearbeiten und Papierkorb; Löschen ist immer rückgängig machbar.
   * Ziehen übernimmt reorder (Zeigerereignisse); mit Alt und Pfeilen oder Bild auf/ab rückt die
   * Kachel per Tastatur.
   */
  import type { Favorite } from '../../domain/types';
  import { favoriteName, truncate } from '../../domain/views';
  import { t } from '../../i18n';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { menu } from '../../ui/menu.svelte';
  import { editFavorite, favoriteMenu } from '../menus';
  import { reorder } from '../reorder.svelte';
  import { app } from '../state.svelte';

  interface Props {
    favorite: Favorite;
  }

  let { favorite }: Props = $props();

  const name = $derived(favoriteName(favorite));
  const labels = $derived(app.settings.labels);
  const shadow = $derived(app.settings.grid.showShadow);
  const tooltip = $derived(favorite.description ? `${name}\n${favorite.url}\n${favorite.description}` : `${name}\n${favorite.url}`);

  function onclick(event: MouseEvent): void {
    event.preventDefault();
    app.openFavorite(favorite, event);
  }

  function onauxclick(event: MouseEvent): void {
    if (event.button !== 1) return;
    event.preventDefault();
    app.openInBackground(favorite);
  }

  /** Alt mit Pfeilen rückt um einen Platz oder eine Reihe, Alt mit Bild auf/ab um eine Seite. */
  function onkeydown(event: KeyboardEvent): void {
    if (!event.altKey || !reorder.canReorder) return;
    const columns = app.settings.grid.columns;
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
      PageUp: -reorder.pageStep,
      PageDown: reorder.pageStep
    };
    const delta = steps[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    void reorder.moveBy(favorite, delta);
  }

  function stop(event: Event, action: () => void): void {
    event.preventDefault();
    event.stopPropagation();
    action();
  }
</script>

<a
  class="tile"
  class:label-above={labels.position === 'above'}
  class:archived={favorite.archivedAt !== null}
  href={favorite.url}
  draggable="false"
  data-favorite-id={favorite.id}
  title={tooltip}
  aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+PageUp Alt+PageDown"
  {onclick}
  {onauxclick}
  {onkeydown}
  onpointerdown={(e) => reorder.pointerDown(e, favorite, e.currentTarget)}
  oncontextmenu={(e) => menu.open(e, favoriteMenu(favorite))}
>
  <span class="icon" class:shadow>
    <span class="image">
      <FavIcon iconRef={favorite.icon.ref} {name} seed={favorite.url} rounded={app.settings.grid.imageRadius} />
    </span>
    <span class="actions">
      <button type="button" class="action edit" title={t('menuEdit')} aria-label={t('menuEdit')} onclick={(e) => stop(e, () => editFavorite(favorite))}>
        <i class="fa-solid fa-pen" aria-hidden="true"></i>
      </button>
      <button type="button" class="action trash" title={t('tileTrashTitle')} aria-label={t('menuTrash')} onclick={(e) => stop(e, () => void app.trashFavorites([favorite.id]))}>
        <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
      </button>
    </span>
  </span>
  {#if labels.show}
    <span class="label">{truncate(name, labels.maxLength)}</span>
  {/if}
</a>

<style>
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: var(--icon-size);
    text-decoration: none;
    color: inherit;
    border-radius: var(--tile-radius);
    transition: transform var(--t-fast), opacity var(--t-fast);
    user-select: none;
    -webkit-user-drag: none;
    touch-action: manipulation;
  }

  .tile :global(img) {
    -webkit-user-drag: none;
  }

  .tile.label-above {
    flex-direction: column-reverse;
  }

  .tile:hover {
    transform: translateY(-3px);
  }

  .icon {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--icon-size);
    height: var(--icon-size);
    border-radius: var(--tile-radius);
    background: var(--tile-bg);
    backdrop-filter: blur(var(--tile-blur));
    border: 1px solid rgba(255, 255, 255, var(--tile-border));
    box-shadow: 0 8px 32px rgba(0, 0, 0, var(--tile-shadow));
    transition: background var(--t-fast);
  }

  .icon.shadow {
    box-shadow: 0 8px 32px rgba(0, 0, 0, var(--tile-shadow)), 0 4px 16px rgba(0, 0, 0, 0.15);
  }

  .tile:hover .icon,
  .tile:focus-visible .icon {
    background: color-mix(in srgb, var(--label-color) 16%, var(--tile-bg));
  }

  .tile:focus-visible {
    outline: none;
  }

  .image {
    width: 70%;
    height: 70%;
    display: flex;
    --fav-icon-size: calc(var(--icon-size) * 0.7);
  }

  .actions {
    position: absolute;
    inset: -8px -8px auto -8px;
    display: flex;
    justify-content: space-between;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--t-fast);
  }

  .tile:hover .actions,
  .tile:focus-visible .actions {
    opacity: 1;
    pointer-events: auto;
  }

  .action {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: var(--surface-solid);
    color: var(--text-muted);
    font-size: 13px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  }

  .action.edit:hover {
    color: var(--accent-contrast);
    background: var(--accent);
    border-color: var(--accent);
  }

  .action.trash:hover {
    color: #fff;
    background: var(--danger);
    border-color: var(--danger);
  }

  .label {
    max-width: calc(var(--icon-size) + var(--grid-gap) - 4px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--label-font);
    font-size: var(--label-size);
    font-weight: var(--label-weight);
    color: var(--label-color);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  }

  :global([data-theme='light']) .label {
    text-shadow: none;
  }

  /* Archivierte erscheinen nur in Suchtreffern, gedämpft. */
  .tile.archived .icon {
    opacity: 0.55;
  }
</style>

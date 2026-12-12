<script lang="ts">
  /**
   * Kachel am Telefon. Tippen öffnet, langes Drücken zeigt das Blatt mit allen Befehlen.
   * Beim Anordnen zieht der Finger die Kachel sofort, ohne zu öffnen.
   */
  import type { Favorite } from '../domain/types';
  import { favoriteName, truncate } from '../domain/views';
  import { app } from '../newtab/state.svelte';
  import FavIcon from '../ui/FavIcon.svelte';
  import { drag } from './drag.svelte';
  import { longpress } from './longPress';
  import { mobile } from './ui.svelte';

  interface Props {
    favorite: Favorite;
    scroller: HTMLElement | null;
  }

  let { favorite, scroller }: Props = $props();
  const name = $derived(favoriteName(favorite));
  const labels = $derived(app.settings.labels);

  function onclick(event: MouseEvent): void {
    event.preventDefault();
    if (mobile.arranging) return;
    app.openFavorite(favorite, event);
  }

  function onpointerdown(event: PointerEvent): void {
    if (mobile.arranging && drag.available) drag.start(event, favorite, event.currentTarget as HTMLElement, scroller);
  }
</script>

<a
  class="tile"
  class:arranging={mobile.arranging}
  class:archived={favorite.archivedAt !== null}
  href={favorite.url}
  draggable="false"
  data-favorite-id={favorite.id}
  {onclick}
  {onpointerdown}
  use:longpress={{ enabled: !mobile.arranging, onlong: () => mobile.openSheet({ kind: 'favorite', favoriteId: favorite.id }) }}
>
  <span class="icon" class:shadow={app.settings.grid.showShadow}>
    <span class="image"><FavIcon iconRef={favorite.icon.ref} {name} seed={favorite.url} rounded={app.settings.grid.imageRadius} /></span>
  </span>
  {#if labels.show}<span class="label">{truncate(name, labels.maxLength)}</span>{/if}
</a>

<style>
  .tile {
    display: grid;
    justify-items: center;
    gap: 7px;
    min-width: 0;
    color: inherit;
    text-decoration: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  .tile.arranging {
    touch-action: none;
  }

  .icon {
    display: grid;
    place-items: center;
    width: var(--m-icon);
    height: var(--m-icon);
    border: 1px solid rgba(255, 255, 255, calc(var(--tile-border) * 0.35));
    border-radius: var(--tile-radius);
    background: var(--tile-bg);
    backdrop-filter: blur(var(--tile-blur));
    transition: transform var(--t-fast);
  }

  .image {
    display: flex;
    width: 64%;
    height: 64%;
    --fav-icon-size: calc(var(--m-icon) * 0.64);
  }

  .icon.shadow {
    box-shadow: 0 8px 22px rgba(0, 0, 0, calc(var(--tile-shadow) * 0.5));
  }

  .tile:active:not(.arranging) .icon {
    transform: scale(0.94);
  }

  .label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--label-font);
    font-size: min(var(--label-size), 14px);
    font-weight: var(--label-weight);
    color: var(--label-color);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  }

  :global([data-theme='light']) .label {
    text-shadow: none;
  }

  .tile.archived .icon {
    opacity: 0.55;
  }
</style>

<script lang="ts">
  /** Favorit als Listenzeile (Suche, Bibliothek): Icon, Name und Adresse, Gruppe rechts. */
  import type { Favorite, Group } from '../domain/types';
  import { favoriteName } from '../domain/views';
  import { hostOf } from '../newtab/syncState.svelte';
  import { app } from '../newtab/state.svelte';
  import FavIcon from '../ui/FavIcon.svelte';
  import { longpress } from './longPress';
  import { mobile } from './ui.svelte';

  interface Props {
    favorite: Favorite;
    group?: Group;
    /** Suchtext, der im Namen und in der Adresse hervorgehoben wird. */
    query?: string;
    meta?: string;
  }

  let { favorite, group, query = '', meta }: Props = $props();
  const name = $derived(favoriteName(favorite));
  const host = $derived(hostOf(favorite.url));

  function parts(text: string): { text: string; hit: boolean }[] {
    const q = query.trim().toLowerCase();
    const at = q ? text.toLowerCase().indexOf(q) : -1;
    if (at < 0) return [{ text, hit: false }];
    return [
      { text: text.slice(0, at), hit: false },
      { text: text.slice(at, at + q.length), hit: true },
      { text: text.slice(at + q.length), hit: false }
    ];
  }

  /** Öffnet immer außerhalb der App (target="_blank"). */
  function onclick(): void {
    app.noteOpenedOutside(favorite);
  }
</script>

<a
  class="row"
  class:archived={favorite.archivedAt !== null}
  href={favorite.url}
  target="_blank"
  rel="noopener noreferrer"
  draggable="false"
  {onclick}
  use:longpress={{ onlong: () => mobile.openSheet({ kind: 'favorite', favoriteId: favorite.id }) }}
>
  <span class="icon"><FavIcon iconRef={favorite.icon.ref} {name} seed={favorite.url} rounded={app.settings.grid.imageRadius} /></span>
  <span class="text">
    <b>{#each parts(name) as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}</b>
    <small>{#each parts(host) as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}{#if meta} · {meta}{/if}</small>
  </span>
  {#if group}<span class="group" title={group.name}>{group.icon}</span>{/if}
</a>

<style>
  .row {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    min-height: 58px;
    padding: 6px 8px;
    border-radius: var(--radius-s);
    color: inherit;
    text-decoration: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  .row:active {
    background: var(--surface-hover);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 6px;
    border-radius: var(--radius-s);
    background: var(--tile-bg);
    --fav-icon-size: 28px;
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

  .text b {
    font-weight: 600;
  }

  .text small {
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  mark {
    border-radius: 3px;
    background: color-mix(in srgb, var(--accent) 45%, transparent);
    color: inherit;
  }

  .group {
    font-size: 18px;
  }

  .archived .icon {
    opacity: 0.55;
  }
</style>

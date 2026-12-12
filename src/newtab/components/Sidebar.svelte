<script lang="ts">
  /**
   * Seitenleiste: Gruppen, automatische Gruppen und unten die Werkzeuge.
   * Gruppen: Klick wählt, Doppelklick bearbeitet, Rechtsklick öffnet das Menü, Ziehen ordnet.
   * Favoriten nimmt eine Gruppe beim Ziehen über reorder an (erkannt über data-group).
   * In schmalen Fenstern bleiben nur die Symbole, Name und Anzahl stehen im Hinweis.
   */
  import * as commands from '../../app/commands';
  import { appVersion } from '../../app/services';
  import { SMART_VIEWS } from '../../domain/smartViews';
  import { formatNumber, t } from '../../i18n';
  import { menu } from '../../ui/menu.svelte';
  import { DRAG_GROUP, dragState } from '../drag.svelte';
  import { groupMenu } from '../menus';
  import { reorder } from '../reorder.svelte';
  import { SMART_META } from '../smartMeta';
  import { app } from '../state.svelte';

  let dropTarget = $state<string | null>(null);
  let list: HTMLDivElement | undefined = $state();

  const version = $derived(appVersion().replace(/^v/, '').replace(/-.*$/, ''));
  const number = formatNumber;

  $effect(() => {
    // Gewählte Gruppe sichtbar halten.
    const id = app.currentGroup?.id;
    if (!list || !id) return;
    list.querySelector<HTMLElement>(`[data-group="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function onDragStart(event: DragEvent, groupId: string): void {
    event.dataTransfer?.setData(DRAG_GROUP, groupId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    dragState.groupId = groupId;
  }

  function onDragOver(event: DragEvent, groupId: string): void {
    if (dragState.groupId === null || dragState.groupId === groupId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    dropTarget = groupId;
  }

  async function onDrop(event: DragEvent, groupId: string): Promise<void> {
    event.preventDefault();
    dropTarget = null;
    const draggedGroup = event.dataTransfer?.getData(DRAG_GROUP);
    if (draggedGroup && draggedGroup !== groupId) {
      const index = app.groups.findIndex((g) => g.id === groupId);
      await app.run(() => commands.moveGroup(draggedGroup, index));
    }
    dragState.reset();
  }

  function toggleSettings(): void {
    if (app.settingsOpen) void app.commitSettings();
    app.settingsOpen = !app.settingsOpen;
  }
</script>

<aside class="sidebar" aria-label={t('sidebarLabel')}>
  <div class="brand" title={`${t('versionTitle')}: ${appVersion()}`}>
    <span class="logo"><i class="fa-solid fa-table-cells-large" aria-hidden="true"></i></span>
    <span class="title">FavGrid</span>
    <span class="version">{version}</span>
  </div>

  <div class="list" bind:this={list}>
    <div class="section">
      <span class="label">{t('sectionGroups')}</span>
      <button type="button" class="section-add" data-action="new-group" title={t('newGroup')} aria-label={t('newGroup')} onclick={() => (app.dialog = { kind: 'group', groupId: null })}>
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
      </button>
    </div>
    <div role="tablist" aria-label={t('groupsLabel')} aria-orientation="vertical">
      {#each app.groups as group (group.id)}
        {@const count = app.counts.get(group.id) ?? 0}
        <button
          type="button"
          role="tab"
          class="entry group"
          aria-selected={group.id === app.currentGroup?.id}
          class:active={group.id === app.currentGroup?.id && !app.searching}
          class:drop={dropTarget === group.id || reorder.hoverGroupId === group.id}
          data-group={group.id}
          style:--group-color={group.color}
          draggable="true"
          title={`${group.name} (${number(count)})\n${t('groupTabTitle')}`}
          onclick={() => app.selectGroup(group.id)}
          ondblclick={() => (app.dialog = { kind: 'group', groupId: group.id })}
          oncontextmenu={(e) => menu.open(e, groupMenu(group))}
          ondragstart={(e) => onDragStart(e, group.id)}
          ondragend={() => { dragState.reset(); dropTarget = null; }}
          ondragover={(e) => onDragOver(e, group.id)}
          ondragleave={() => dropTarget === group.id && (dropTarget = null)}
          ondrop={(e) => onDrop(e, group.id)}
        >
          <span class="symbol emoji" aria-hidden="true">{group.icon}</span>
          <span class="name">{group.name}</span>
          <span class="count">{number(count)}</span>
        </button>
      {/each}
    </div>

    <div class="section"><span class="label">{t('sectionSmart')}</span></div>
    {#each SMART_VIEWS as smart (smart)}
      {@const meta = SMART_META[smart]}
      <button
        type="button"
        class="entry"
        class:active={app.view.kind === 'smart' && app.view.smart === smart && !app.searching}
        aria-current={app.view.kind === 'smart' && app.view.smart === smart ? 'true' : undefined}
        title={`${meta.label()} (${number(app.smartCounts[smart])})\n${meta.title()}`}
        onclick={() => app.selectSmart(smart)}
      >
        <span class="symbol"><i class={meta.icon} aria-hidden="true"></i></span>
        <span class="name">{meta.label()}</span>
        <span class="count">{number(app.smartCounts[smart])}</span>
      </button>
    {/each}
  </div>

  <div class="foot">
    <button type="button" class="entry" data-action="library" class:active={app.view.kind === 'library'} aria-current={app.view.kind === 'library' ? 'true' : undefined} title={t('library')} onclick={() => app.selectLibrary()}>
      <span class="symbol"><i class="fa-solid fa-table-list" aria-hidden="true"></i></span>
      <span class="name">{t('library')}</span>
      <span class="count">{number(app.library?.favorites.length ?? 0)}</span>
    </button>
    <button type="button" class="entry" data-action="cleanup" class:active={app.view.kind === 'cleanup'} aria-current={app.view.kind === 'cleanup' ? 'true' : undefined} title={t('cleanupOpenTitle', number(app.cleanup?.open ?? 0))} onclick={() => app.selectCleanup()}>
      <span class="symbol"><i class="fa-solid fa-broom" aria-hidden="true"></i></span>
      <span class="name">{t('cleanup')}</span>
      <span class="count accent">{app.cleanup && app.cleanup.open > 0 ? number(app.cleanup.open) : ''}</span>
    </button>
    <button type="button" class="entry" data-action="trash" title={t('trashTitle')} onclick={() => (app.dialog = { kind: 'trash' })}>
      <span class="symbol"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></span>
      <span class="name">{t('trashTitle')}</span>
      <span class="count">{app.trashCount > 0 ? number(app.trashCount) : ''}</span>
    </button>
    <button type="button" class="entry" data-action="settings" class:active={app.settingsOpen} aria-pressed={app.settingsOpen} title={t('settings')} onclick={toggleSettings}>
      <span class="symbol"><i class="fa-solid fa-sliders" aria-hidden="true"></i></span>
      <span class="name">{t('settings')}</span>
      <span class="count"></span>
    </button>
  </div>
</aside>

<style>
  .sidebar {
    display: grid;
    grid-template-rows: var(--top-height) minmax(0, 1fr) auto;
    min-height: 0;
    height: 100vh;
    background: var(--surface);
    backdrop-filter: var(--glass);
    border-right: 1px solid var(--line);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 20px;
    font-size: var(--fs-large);
    font-weight: 700;
    letter-spacing: 0.02em;
    min-width: 0;
  }

  .logo {
    flex: none;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 7px;
    background: var(--accent);
    color: var(--accent-contrast);
    font-size: 15px;
  }

  .version {
    margin-left: auto;
    color: var(--text-faint);
    font-size: 13px;
    font-weight: 500;
  }

  .list {
    overflow-y: auto;
    overflow-x: hidden;
    padding: 0 12px 8px;
    scrollbar-width: thin;
  }

  .section {
    display: flex;
    align-items: center;
    min-height: 28px;
    margin: 8px 8px 0;
    color: var(--text-faint);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .section-add {
    margin-left: auto;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: none;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-faint);
  }

  .section-add:hover {
    background: var(--surface-hover);
    color: var(--text);
  }

  .entry {
    --group-color: var(--text);
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 36px;
    padding: 0 10px;
    border: none;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-muted);
    text-align: left;
    transition: background var(--t-fast), color var(--t-fast);
  }

  .entry:focus-visible,
  .section-add:focus-visible {
    outline: none;
    background: var(--surface-select);
    color: var(--text);
  }

  .entry:hover {
    background: var(--surface-hover);
    color: var(--text);
  }

  .entry.active {
    background: var(--surface-select);
    color: var(--text);
    font-weight: 600;
  }

  .entry.group.active {
    background: color-mix(in srgb, var(--group-color) 26%, var(--surface-select));
  }

  .entry.drop {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
    color: var(--text);
  }

  .symbol {
    text-align: center;
    color: var(--text-faint);
    font-size: 15px;
  }

  .symbol.emoji {
    font-size: 18px;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    min-width: 2ch;
    text-align: right;
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-variant-numeric: tabular-nums;
  }

  .count.accent {
    color: var(--accent);
    font-weight: 600;
  }

  .entry.active .count {
    color: var(--text-muted);
  }

  .foot {
    display: grid;
    gap: 2px;
    padding: 8px 12px 12px;
    border-top: 1px solid var(--line);
  }

  /* Schmale Fenster: nur Symbole. */
  @media (max-width: 1000px) {
    .brand {
      justify-content: center;
      padding: 0;
    }

    .brand .title,
    .brand .version,
    .name,
    .count,
    .section .label {
      display: none;
    }

    .section {
      justify-content: center;
      margin: 8px 0 2px;
      border-top: 1px solid var(--line);
      padding-top: 6px;
    }

    .section-add {
      margin-left: 0;
    }

    .list,
    .foot {
      padding-left: 8px;
      padding-right: 8px;
    }

    .entry {
      grid-template-columns: 1fr;
      justify-items: center;
      padding: 0;
    }
  }
</style>

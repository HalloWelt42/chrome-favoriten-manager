<script lang="ts">
  /**
   * Kopf am Telefon: Marke, Sync-Stand, Hell/Dunkel/System (ein Knopf); darunter die Suche und auf dem
   * Start die Gruppen als Reiter. Gruppen nehmen beim Anordnen eine gezogene Kachel an.
   */
  import { formatNumber, t } from '../i18n';
  import { THEME_LABELS } from '../newtab/labels';
  import { syncView } from '../newtab/syncState.svelte';
  import AppLogo from '../ui/AppLogo.svelte';
  import { app } from '../newtab/state.svelte';
  import { drag } from './drag.svelte';
  import { mobile, pageTitle } from './ui.svelte';

  interface Props {
    tab: 'start' | 'library' | 'more';
  }

  let { tab }: Props = $props();
  let chips: HTMLDivElement | undefined = $state();

  syncView.start();

  const searchable = $derived(tab === 'start' || tab === 'library');
  /** Offene Unterseite von Mehr: der Kopf zeigt Zurück und ihren Titel. */
  const subpage = $derived(tab === 'more' ? mobile.page : null);

  // Gewählte Gruppe im Reiterband sichtbar halten.
  $effect(() => {
    const id = app.view.kind === 'group' ? app.currentGroup?.id : null;
    if (!chips || !id) return;
    chips.querySelector<HTMLElement>(`[data-group="${CSS.escape(id)}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  });

  /** Ein Tipp wechselt der Reihe nach: System, Hell, Dunkel. */
  const THEME_CYCLE = ['system', 'light', 'dark'] as const;
  const theme = $derived(THEME_LABELS[app.settings.theme]);

  function nextTheme(): void {
    const at = THEME_CYCLE.indexOf(app.settings.theme);
    app.patchSettings({ theme: THEME_CYCLE[(at + 1) % THEME_CYCLE.length] });
  }

  function openSync(): void {
    if (syncView.review) {
      app.dialog = { kind: 'syncReview' };
      return;
    }
    mobile.more = true;
    mobile.page = null;
  }
</script>

<header class="head" data-rahmen="kopf">
  {#if subpage}
    <button type="button" class="rund" data-action="back" aria-label={t('mobileMore')} title={t('mobileMore')} onclick={() => (mobile.page = null)}>
      <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
    </button>
    <h1>{pageTitle(subpage)}</h1>
  {:else if tab === 'more'}
    <h1>{t('mobileMore')}</h1>
  {:else}
    <h1 class="brand"><AppLogo />FavGrid</h1>
  {/if}
  <button type="button" class="pille sync {syncView.lamp}" data-action="sync" title={t('syncLampTitle', syncView.label)} onclick={openSync}>
    <span class="punkt" aria-hidden="true"></span>{syncView.shortLabel}
  </button>
  <button type="button" class="rund" data-action="theme" data-theme={app.settings.theme} title={t(theme.label)} aria-label={t(theme.label)} onclick={nextTheme}>
    <i class={theme.icon} aria-hidden="true"></i>
  </button>
</header>

{#if searchable}
  <div class="bars">
  <div class="find" class:with-menu={tab === 'start'}>
    {#if tab === 'start'}
      <button type="button" class="menu" data-action="groups" title={t('mobileAllGroups')} aria-label={t('mobileAllGroups')} onclick={() => mobile.openSheet({ kind: 'groups' })}>
        <i class="fa-solid fa-bars" aria-hidden="true"></i>
      </button>
    {/if}
    <label class="search" class:filled={app.searchText.length > 0}>
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <input type="search" placeholder={t('mobileSearch')} bind:value={app.searchText} enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" />
      {#if app.searchText}
        <button type="button" class="clear" aria-label={t('close')} onclick={() => (app.searchText = '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      {/if}
    </label>
  </div>

  {#if tab === 'start' && !app.searching}
    <div class="chips" bind:this={chips}>
      {#each app.groups as group (group.id)}
        <button
          type="button"
          class="chip"
          class:active={app.view.kind === 'group' && group.id === app.currentGroup?.id}
          class:drop={drag.hoverGroupId === group.id}
          data-group={group.id}
          onclick={() => app.selectGroup(group.id)}
        >
          <span class="emoji">{group.icon}</span>{group.name}<span class="count">{formatNumber(app.counts.get(group.id) ?? 0)}</span>
        </button>
      {/each}
    </div>
  {/if}
  </div>
{/if}

<style>
  /* Kopf wie in den Appkern-Apps (.mobil .t-kopf): Titel links, Pille und runder Knopf rechts.
     Höhe und Abstand zur Statusleiste kommen vom Rahmen (data-rahmen="kopf"). */
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-inline: var(--rahmen-rand);
    background: var(--panel);
  }

  h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: 21px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .rund {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text-muted);
    font-size: 17px;
  }

  .pille {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text-muted);
    font: inherit;
    font-size: 14px;
    white-space: nowrap;
  }

  .punkt {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--text-faint);
  }

  .sync.ok .punkt {
    background: var(--success);
  }

  .sync.running .punkt {
    background: var(--warning);
  }

  .sync.error .punkt {
    background: var(--danger);
  }

  .sync.waiting {
    background: color-mix(in srgb, var(--warning) 18%, var(--surface));
    color: var(--warning);
  }

  .sync.waiting .punkt {
    background: var(--warning);
  }

  /* Suche mit Gruppenmenü und Reiterband: fest unter dem Kopf, rollen nicht mit dem Inhalt. */
  .bars {
    flex: none;
    display: grid;
    gap: 10px;
    padding: 8px var(--rahmen-rand) 10px;
    background: linear-gradient(var(--panel), transparent);
  }

  .find {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .find.with-menu {
    grid-template-columns: 44px minmax(0, 1fr);
  }

  .menu {
    height: 44px;
    border: 1px solid var(--line);
    border-radius: var(--radius-m);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
    font-size: 17px;
  }

  .search {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 4px 0 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-m);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-faint);
  }

  .search.filled {
    background: var(--panel);
    color: var(--text);
  }

  /* 16px und mehr: iOS vergrößert die Seite sonst beim Tippen ins Feld. */
  .search input {
    min-width: 0;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: max(16px, var(--fs-base));
    outline: none;
  }

  .search input::-webkit-search-cancel-button {
    display: none;
  }

  .clear {
    width: 36px;
    height: 36px;
    border: none;
    background: none;
    color: var(--text-faint);
  }

  .chips {
    display: flex;
    gap: 6px;
    margin: 0 calc(-1 * var(--rahmen-rand));
    padding: 0 var(--rahmen-rand);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chips::-webkit-scrollbar {
    display: none;
  }

  .chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 38px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    white-space: nowrap;
  }

  .chip.active {
    border-color: transparent;
    background: var(--surface-select);
    color: var(--text);
  }

  .chip.drop {
    background: color-mix(in srgb, var(--accent) 40%, var(--surface));
    color: var(--text);
  }

  .chip .count {
    color: var(--text-faint);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .emoji {
    font-size: 16px;
  }
</style>

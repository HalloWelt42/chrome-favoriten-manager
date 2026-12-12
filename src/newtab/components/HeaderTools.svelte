<script lang="ts">
  /**
   * Werkzeuge rechts im Kopf: laufende Icon-Suche, Sortierung, Darstellung (Dunkel, Hell, System
   * per Tipp) und Schrift kleiner/größer. Alles wirkt sofort und bleibt gespeichert.
   */
  import { SORT_MODES, THEME_MODES, UI_SCALES } from '../../domain/settingsSpec';
  import type { SortMode, ThemeMode } from '../../domain/types';
  import { t, type MessageKey } from '../../i18n';
  import { menu } from '../../ui/menu.svelte';
  import { app } from '../state.svelte';

  const SORT_LABELS: Record<SortMode, MessageKey> = {
    manual: 'sortManual',
    'name-asc': 'sortNameAsc',
    'name-desc': 'sortNameDesc',
    'date-desc': 'sortNewest',
    'date-asc': 'sortOldest',
    'visits-desc': 'sortVisits'
  };

  const THEME: Record<ThemeMode, { icon: string; label: MessageKey }> = {
    dark: { icon: 'fa-solid fa-moon', label: 'themeDark' },
    light: { icon: 'fa-solid fa-sun', label: 'themeLight' },
    system: { icon: 'fa-solid fa-circle-half-stroke', label: 'themeSystem' }
  };

  const theme = $derived(app.settings.theme);
  const nextTheme = $derived(THEME_MODES[(THEME_MODES.indexOf(theme) + 1) % THEME_MODES.length]!);
  const scaleIndex = $derived(UI_SCALES.indexOf(app.settings.uiScale));
  const sortable = $derived(app.view.kind === 'group' && !app.searching);
  const sortTitle = $derived(sortable ? t('sortTitle', t(SORT_LABELS[app.settings.view.sort])) : t('smartNoReorder'));

  function openSortMenu(event: MouseEvent): void {
    menu.open(
      event,
      SORT_MODES.map((mode) => ({
        label: t(SORT_LABELS[mode]),
        icon: mode === app.settings.view.sort ? 'fa-solid fa-check' : 'fa-regular fa-circle',
        run: () => {
          app.patchSettings({ view: { sort: mode } });
          app.page = 0;
        }
      }))
    );
  }

  function stepScale(delta: number): void {
    const next = UI_SCALES[scaleIndex + delta];
    if (next) app.patchSettings({ uiScale: next });
  }
</script>

<div class="tools">
  {#if app.autoIconPending > 0}
    <span class="chip" title={t('iconSearchRunningTitle')}>
      <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
      {t('iconSearchRunning', app.autoIconPending)}
    </span>
  {/if}
  <button
    type="button"
    class="tool"
    data-action="sort"
    class:on={sortable && app.settings.view.sort !== 'manual'}
    disabled={!sortable}
    title={sortTitle}
    aria-label={sortTitle}
    onclick={openSortMenu}
  >
    <i class="fa-solid fa-arrow-down-wide-short" aria-hidden="true"></i>
  </button>
  <button
    type="button"
    class="tool"
    data-action="theme"
    title={t('themeNow', t(THEME[theme].label), t(THEME[nextTheme].label))}
    aria-label={t('themeNow', t(THEME[theme].label), t(THEME[nextTheme].label))}
    onclick={() => app.patchSettings({ theme: nextTheme })}
  >
    <i class={THEME[theme].icon} aria-hidden="true"></i>
  </button>
  <button type="button" class="tool text" disabled={scaleIndex <= 0} title={t('fontSmaller')} aria-label={t('fontSmaller')} onclick={() => stepScale(-1)}>A-</button>
  <button type="button" class="tool text" disabled={scaleIndex >= UI_SCALES.length - 1} title={t('fontLarger')} aria-label={t('fontLarger')} onclick={() => stepScale(1)}>A+</button>
</div>

<style>
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .chip,
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 40px;
    min-width: 40px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
    font-size: var(--fs-small);
    font-weight: 600;
    white-space: nowrap;
  }

  .chip i {
    color: var(--accent);
  }

  .tool {
    transition: background var(--t-fast), color var(--t-fast);
  }

  .tool:focus-visible {
    outline: none;
  }

  .tool:focus-visible,
  .tool:hover:not(:disabled) {
    background: var(--surface-select);
    color: var(--text);
  }

  .tool.on {
    background: var(--surface-select);
    color: var(--text);
  }

  .tool:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>

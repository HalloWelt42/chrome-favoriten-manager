<script lang="ts">
  /** Darstellung (Aa): Hell, Dunkel, System und die Schriftgröße; gespeichert wie im Browser. */
  import { UI_SCALE_PX, UI_SCALES, THEME_MODES } from '../domain/settingsSpec';
  import { t } from '../i18n';
  import { THEME_LABELS } from '../newtab/labels';
  import { app } from '../newtab/state.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Sheet from './Sheet.svelte';
  import { mobile } from './ui.svelte';

  const s = $derived(app.settings);
  const scaleIndex = $derived(UI_SCALES.indexOf(s.uiScale));
  const percent = $derived(Math.round((UI_SCALE_PX[s.uiScale] / UI_SCALE_PX.normal) * 100));

  function step(delta: number): void {
    const next = UI_SCALES[scaleIndex + delta];
    if (next) app.patchSettings({ uiScale: next });
  }
</script>

<Sheet title={t('mobileAppearance')} onclose={() => mobile.closeSheet()}>
  <div class="block">
    <Segmented
      label={t('settingTheme')}
      value={s.theme}
      options={THEME_MODES.map((mode) => ({ value: mode, label: t(THEME_LABELS[mode].label), icon: THEME_LABELS[mode].icon }))}
      onchange={(v) => app.patchSettings({ theme: v })}
    />
  </div>
  <div class="size" role="group" aria-label={t('settingUiScale')}>
    <button type="button" data-action="smaller" aria-label={t('settingUiScale')} disabled={scaleIndex <= 0} onclick={() => step(-1)}>A-</button>
    <b>{t('mobileFontSize', percent)}</b>
    <button type="button" data-action="larger" aria-label={t('settingUiScale')} disabled={scaleIndex >= UI_SCALES.length - 1} onclick={() => step(1)}>A+</button>
  </div>
</Sheet>

<style>
  .block {
    padding: 4px 4px 12px;
  }

  .size {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) 64px;
    align-items: center;
    gap: 8px;
    padding: 0 4px 8px;
  }

  .size button {
    height: 48px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-weight: 700;
  }

  .size button:disabled {
    opacity: 0.4;
  }

  .size b {
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
</style>

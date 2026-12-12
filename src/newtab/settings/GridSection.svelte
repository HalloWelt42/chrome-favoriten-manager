<script lang="ts">
  import { RANGES } from '../../domain/settingsSpec';
  import { t } from '../../i18n';
  import RangeField from '../../ui/RangeField.svelte';
  import { app } from '../state.svelte';
  import TilesSection from './TilesSection.svelte';

  const grid = $derived(app.settings.grid);
</script>

<h3 class="settings-heading">{t('headingLayout')}</h3>
<RangeField label={t('gridColumns')} title={t('gridColumnsTitle')} value={grid.columns} range={RANGES.columns} oninput={(v) => app.patchSettings({ grid: { columns: v } })} />
<RangeField label={t('gridRows')} title={t('gridRowsTitle')} value={grid.rows} range={RANGES.rows} oninput={(v) => app.patchSettings({ grid: { rows: v } })} />
<RangeField label={t('gridIconSize')} value={grid.iconSize} range={RANGES.iconSize} unit=" px" oninput={(v) => app.patchSettings({ grid: { iconSize: v } })} />
<RangeField label={t('gridGap')} value={grid.gap} range={RANGES.gap} unit=" px" oninput={(v) => app.patchSettings({ grid: { gap: v } })} />


<TilesSection />

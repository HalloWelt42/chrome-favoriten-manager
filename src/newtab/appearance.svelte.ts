/** Darstellung aus den Einstellungen: Thema, Akzent, Schriftgröße, Raster, Kacheln und Beschriftung. */
import { UI_SCALE_PX } from '../domain/settingsSpec';
import { app } from './state.svelte';

function contrastText(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return lum > 0.6 ? '#111111' : '#ffffff';
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const LABEL_FONTS = {
  barlow: "'Barlow', system-ui, sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
} as const;

/** Einstellungen als CSS-Variablen an die Wurzel; alles Weitere liest nur Variablen. Im Aufbau einer Komponente aufrufen. */
export function useAppearance(): void {
  $effect(() => {
    if (!app.library) return;
    const s = app.settings;
    const root = document.documentElement;
    const light = app.theme === 'light';
    root.dataset.theme = app.theme;
    const vars: Record<string, string> = {
      '--accent': s.accentColor,
      '--accent-contrast': contrastText(s.accentColor),
      '--fs-base': `${UI_SCALE_PX[s.uiScale]}px`,
      '--cols': String(s.grid.columns),
      '--rows': String(s.grid.rows),
      '--icon-size': `${s.grid.iconSize}px`,
      '--fav-icon-size': `${s.grid.iconSize}px`,
      '--grid-gap': `${s.grid.gap}px`,
      '--tile-radius': `${s.grid.borderRadius}%`,
      '--tile-bg': hexToRgba(light ? s.tiles.bgLight : s.tiles.bgDark, s.tiles.opacity / 100),
      '--tile-blur': `${s.tiles.glassBlur}px`,
      '--tile-border': String(s.tiles.glassBorder / 100),
      '--tile-shadow': String(s.tiles.glassShadow / 100),
      '--label-size': `${s.labels.fontSize}px`,
      '--label-weight': s.labels.fontWeight,
      '--label-color': light ? s.labels.colorLight : s.labels.colorDark,
      '--label-font': s.labels.font === 'custom' ? `${s.labels.customFont || 'inherit'}, system-ui, sans-serif` : LABEL_FONTS[s.labels.font]
    };
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  });
}

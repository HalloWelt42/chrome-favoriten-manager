/** Bezeichnungen und Symbole für Sortierung, Thema und Schriftgröße; eine Quelle für Browser und Telefon. */
import type { LibraryFilter } from '../domain/libraryList';
import type { SortMode, ThemeMode, UiScale } from '../domain/types';
import type { MessageKey } from '../i18n';

export const SORT_LABELS: Record<SortMode, MessageKey> = {
  manual: 'sortManual',
  'name-asc': 'sortNameAsc',
  'name-desc': 'sortNameDesc',
  'date-desc': 'sortNewest',
  'date-asc': 'sortOldest',
  'visits-desc': 'sortVisits'
};

/** Kurzform für enge Köpfe (Telefon). */
export const SORT_SHORT_LABELS: Record<SortMode, MessageKey> = {
  manual: 'sortShortManual',
  'name-asc': 'sortShortNameAsc',
  'name-desc': 'sortShortNameDesc',
  'date-desc': 'sortShortNewest',
  'date-asc': 'sortShortOldest',
  'visits-desc': 'sortShortVisits'
};

export const THEME_LABELS: Record<ThemeMode, { icon: string; label: MessageKey }> = {
  dark: { icon: 'fa-solid fa-moon', label: 'themeDark' },
  light: { icon: 'fa-solid fa-sun', label: 'themeLight' },
  system: { icon: 'fa-solid fa-circle-half-stroke', label: 'themeSystem' }
};

export const UI_SCALE_LABELS: Record<UiScale, MessageKey> = {
  normal: 'uiScaleNormal',
  large: 'uiScaleLarge',
  xlarge: 'uiScaleXLarge'
};

export const LIBRARY_FILTER_LABELS: Record<LibraryFilter, MessageKey> = {
  all: 'filterAll',
  home: 'filterHome',
  never: 'filterNever',
  duplicate: 'filterDuplicate',
  noIcon: 'filterNoIcon',
  http: 'filterHttp',
  archived: 'filterArchived'
};

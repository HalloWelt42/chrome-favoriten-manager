/**
 * Zustand der Telefon-Oberfläche, der nur hier gilt: offenes Blatt, offene Seite, Reiter "Mehr"
 * und Anordnen. Alles über Favoriten und Gruppen bleibt im gemeinsamen Zustand (app).
 */
import { t, type MessageKey } from '../i18n';
import type { MenuItem } from '../ui/menu.svelte';

export type Sheet =
  | { kind: 'groups' }
  | { kind: 'favorite'; favoriteId: string }
  | { kind: 'actions'; title: string; items: MenuItem[] };

/** Ganze Seiten über dem Reiter "Mehr". */
export type Page = 'sync' | 'trash' | 'snapshots' | 'appearance' | 'labels' | 'about';

/** Titel der Seiten; der Kopf zeigt ihn (eine Stelle, keine zweite Überschrift auf der Seite). */
const PAGE_TITLES: Record<Page, MessageKey> = {
  sync: 'sectionSync',
  trash: 'trashTitle',
  snapshots: 'snapshotsTitle',
  appearance: 'mobileAccentBackground',
  labels: 'mobileLabelsTiles',
  about: 'mobileAbout'
};

export const pageTitle = (page: Page): string => t(PAGE_TITLES[page]);

class MobileUi {
  more = $state(false);
  sheet = $state<Sheet | null>(null);
  page = $state<Page | null>(null);
  /** Anordnen: Kacheln lassen sich sofort ziehen, Tippen öffnet nicht. */
  arranging = $state(false);

  openSheet(sheet: Sheet): void {
    this.sheet = sheet;
  }

  closeSheet(): void {
    this.sheet = null;
  }
}

export const mobile = new MobileUi();

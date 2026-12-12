/**
 * Zustand der Telefon-Oberfläche, der nur hier gilt: offenes Blatt, offene Seite, Reiter "Mehr"
 * und Anordnen. Alles über Favoriten und Gruppen bleibt im gemeinsamen Zustand (app).
 */
import type { MenuItem } from '../ui/menu.svelte';

export type Sheet =
  | { kind: 'groups' }
  | { kind: 'favorite'; favoriteId: string }
  | { kind: 'appearance' }
  | { kind: 'actions'; title: string; items: MenuItem[] };

/** Ganze Seiten über dem Reiter "Mehr". */
export type Page = 'sync' | 'appearance' | 'labels' | 'about';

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

/**
 * Umsortieren und Verschieben von Favoriten mit Maus, Stift oder Finger.
 *
 * Eigenes Ziehen statt HTML5-Drag: Die Kachel hebt sich ab und folgt dem Zeiger, an der
 * Zielstelle entsteht eine Lücke, die Nachbarn rücken nach. Am Rand des Rasters wird
 * geblättert, die Seitenknöpfe und die Gruppen nehmen den Favoriten ebenfalls an.
 * Ohne Ziehen geht dasselbe über Tastatur und Kontextmenü (moveBy, moveTo).
 *
 * Erkannt werden die Ziele über Datenattribute im Markup:
 *   data-entry="<Index>"   Platz im angeordneten Raster (Favorit oder Lücke)
 *   data-entry-add="<Seite>"   Hinzufügen-Kachel einer Seite
 *   data-grid              freie Fläche des Rasters
 *   data-edge="prev|next"  Blätterrand
 *   data-page-target="<Seite>"   Seitenknopf
 *   data-group="<ID>"      Gruppe in der Gruppenleiste
 */
import { tick } from 'svelte';
import * as commands from '../app/commands';
import type { Favorite } from '../domain/types';
import { itemsPerPage, pageOfIndex } from '../domain/views';
import { t } from '../i18n';
import { app } from './state.svelte';

/** So weit muss sich die Maus mit gedrückter Taste bewegen, bevor das Ziehen beginnt. */
const START_DISTANCE_PX = 6;
/** So lange hält ein Finger still, bevor das Ziehen beginnt (sonst wird gewischt). */
const TOUCH_HOLD_MS = 350;
/** Verweildauer am Rand bis zum Blättern; die Laufanzeige nutzt denselben Wert. */
export const EDGE_FLIP_MS = 600;
/** Verweildauer über einem Seitenknopf bis zum Wechsel. */
const PAGE_HOVER_MS = 300;

interface Press {
  favorite: Favorite;
  pointerId: number;
  x: number;
  y: number;
  tile: HTMLElement;
  touch: boolean;
  holdTimer: ReturnType<typeof setTimeout> | null;
}

class Reorder {
  /** Der gezogene Favorit, solange gezogen wird. */
  active = $state<Favorite | null>(null);
  /** Einfügestelle in der Liste ohne den gezogenen Favoriten (zugleich Index der Lücke). */
  target = $state(0);
  /** Reihenfolge darf sich ändern: eigene Sortierung und keine Suche. Sonst nur Gruppenwechsel. */
  sortable = $state(false);
  /** Lage der abgehobenen Kachel. */
  ghost = $state({ x: 0, y: 0, width: 0 });
  edge = $state<'prev' | 'next' | null>(null);
  /** Zählt die Blätterläufe am Rand, damit die Laufanzeige jedes Mal neu beginnt. */
  edgeRound = $state(0);
  hoverGroupId = $state<string | null>(null);
  hoverPage = $state<number | null>(null);
  /** Ansage für Bildschirmleser nach dem Verschieben. */
  announcement = $state('');

  private press: Press | null = null;
  private grab = { dx: 0, dy: 0 };
  private from = 0;
  private edgeTimer: ReturnType<typeof setTimeout> | null = null;
  private pageTimer: ReturnType<typeof setTimeout> | null = null;

  /** Kachel gedrückt: noch kein Ziehen, erst Weg oder Haltezeit entscheiden. */
  pointerDown(event: PointerEvent, favorite: Favorite, tile: HTMLElement): void {
    if (this.press || this.active || event.button !== 0 || !event.isPrimary) return;
    if ((event.target as HTMLElement).closest('.action')) return;
    const touch = event.pointerType === 'touch';
    this.press = { favorite, pointerId: event.pointerId, x: event.clientX, y: event.clientY, tile, touch, holdTimer: null };
    if (touch) this.press.holdTimer = setTimeout(() => this.begin(this.press!.x, this.press!.y), TOUCH_HOLD_MS);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('blur', this.onCancel);
  }

  private onMove = (event: PointerEvent): void => {
    const press = this.press;
    if (!press || event.pointerId !== press.pointerId) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > START_DISTANCE_PX;
    if (!this.active) {
      if (!moved) return;
      // Ein Finger, der sich vor Ablauf der Haltezeit bewegt, wischt oder rollt.
      if (press.touch) return this.cleanup();
      this.begin(press.x, press.y);
    }
    event.preventDefault();
    this.ghost = { ...this.ghost, x: event.clientX - this.grab.dx, y: event.clientY - this.grab.dy };
    this.hitTest(event.clientX, event.clientY);
  };

  private onUp = (event: PointerEvent): void => {
    if (!this.press || event.pointerId !== this.press.pointerId) return;
    if (this.active) {
      this.swallowNextClick();
      void this.commit();
    }
    this.cleanup();
  };

  private onCancel = (): void => this.cleanup();

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.active) return;
    event.preventDefault();
    event.stopPropagation();
    this.cleanup();
  };

  private begin(x: number, y: number): void {
    const press = this.press;
    if (!press) return;
    const rect = press.tile.getBoundingClientRect();
    this.grab = { dx: x - rect.left, dy: y - rect.top };
    this.from = app.visibleList.findIndex((f) => f.id === press.favorite.id);
    this.target = Math.max(0, this.from);
    this.sortable = app.arrangeable && app.settings.view.sort === 'manual';
    this.ghost = { x: rect.left, y: rect.top, width: rect.width };
    this.active = press.favorite;
    document.documentElement.classList.add('reordering');
  }

  /** Was liegt unter dem Zeiger? Gruppe, Seitenknopf, Rand oder ein Platz im Raster. */
  private hitTest(x: number, y: number): void {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const group = el?.closest<HTMLElement>('[data-group]')?.dataset.group ?? null;
    this.hoverGroupId = group && group !== this.active?.groupId ? group : null;

    const pageTarget = el?.closest<HTMLElement>('[data-page-target]')?.dataset.pageTarget;
    this.hoverPageTarget(pageTarget === undefined ? null : Number(pageTarget));

    const edge = el?.closest<HTMLElement>('[data-edge]')?.dataset.edge;
    this.setEdge(edge === 'prev' || edge === 'next' ? edge : null);

    if (!this.sortable || group || pageTarget !== undefined || edge) return;
    const entry = el?.closest<HTMLElement>('[data-entry]')?.dataset.entry;
    if (entry !== undefined) {
      // Die Lücke übernimmt den Platz des Eintrags unter dem Zeiger; danach liegt sie selbst
      // unter dem Zeiger, das hält sie ruhig.
      this.target = this.clampTarget(Number(entry));
      return;
    }
    const addPage = el?.closest<HTMLElement>('[data-entry-add]')?.dataset.entryAdd;
    if (addPage !== undefined) {
      this.target = this.clampTarget(Number(addPage) * this.perItems);
      return;
    }
    // Freie Fläche hinter dem letzten Eintrag der letzten Seite: ans Ende.
    if (el?.closest('[data-grid]') && app.pageSlice.page === app.pageSlice.pageCount - 1) {
      this.target = this.lastIndex;
    }
  }

  private get perItems(): number {
    return itemsPerPage(app.perPage, app.arrangeable);
  }

  private get lastIndex(): number {
    return Math.max(0, app.visibleList.length - 1);
  }

  private clampTarget(index: number): number {
    return Math.max(0, Math.min(index, this.lastIndex));
  }

  private setEdge(edge: 'prev' | 'next' | null): void {
    const { page, pageCount } = app.pageSlice;
    const possible = edge === 'prev' ? page > 0 : edge === 'next' ? page < pageCount - 1 : false;
    const next = possible ? edge : null;
    if (next === this.edge) return;
    this.edge = next;
    if (this.edgeTimer) clearTimeout(this.edgeTimer);
    this.edgeTimer = null;
    if (next) this.scheduleEdgeFlip();
  }

  private scheduleEdgeFlip(): void {
    this.edgeRound++;
    this.edgeTimer = setTimeout(() => {
      const edge = this.edge;
      if (!edge || !this.active) return;
      this.flipTo(app.pageSlice.page + (edge === 'next' ? 1 : -1));
      const { page, pageCount } = app.pageSlice;
      if (edge === 'next' ? page < pageCount - 1 : page > 0) this.scheduleEdgeFlip();
      else this.edge = null;
    }, EDGE_FLIP_MS);
  }

  private hoverPageTarget(page: number | null): void {
    if (page === this.hoverPage) return;
    this.hoverPage = page;
    if (this.pageTimer) clearTimeout(this.pageTimer);
    this.pageTimer = page === null ? null : setTimeout(() => this.flipTo(page), PAGE_HOVER_MS);
  }

  /** Blättert und holt die Lücke auf die neue Seite: von hinten kommend vorn, von vorn kommend hinten. */
  private flipTo(page: number): void {
    app.goToPage(page);
    if (!this.sortable) return;
    const shown = app.pageSlice.page;
    const slotPage = pageOfIndex(this.target, app.perPage, app.arrangeable);
    if (shown > slotPage) this.target = this.clampTarget(shown * this.perItems);
    else if (shown < slotPage) this.target = this.clampTarget((shown + 1) * this.perItems - 1);
  }

  private async commit(): Promise<void> {
    const fav = this.active;
    if (!fav) return;
    const groupId = this.hoverGroupId;
    if (groupId) {
      const name = app.groups.find((g) => g.id === groupId)?.name ?? '';
      await app.run(() => commands.moveFavorites([fav.id], groupId), t('toastMovedTo', name));
      return;
    }
    if (this.sortable && this.target !== this.from) {
      const target = this.target;
      await app.run(() => commands.moveFavoriteWithinGroup(fav.id, target));
      this.announce(target);
    }
  }

  /** Nach dem Loslassen folgt ein Klick; der darf die Seite nicht öffnen. */
  private swallowNextClick(): void {
    const swallow = (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
  }

  private cleanup(): void {
    if (this.press?.holdTimer) clearTimeout(this.press.holdTimer);
    if (this.edgeTimer) clearTimeout(this.edgeTimer);
    if (this.pageTimer) clearTimeout(this.pageTimer);
    this.edgeTimer = this.pageTimer = null;
    this.press = null;
    this.active = null;
    this.edge = null;
    this.hoverGroupId = null;
    this.hoverPage = null;
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('blur', this.onCancel);
    document.documentElement.classList.remove('reordering');
  }

  // -- Ohne Ziehen: Tastatur und Kontextmenü -----------------------------------

  /** Ob die Reihenfolge gerade geändert werden kann (eigene Sortierung, keine Suche). */
  get canReorder(): boolean {
    return app.arrangeable && app.settings.view.sort === 'manual';
  }

  /** Verschiebt um delta Plätze; ganze Seiten über pageStep. */
  async moveBy(favorite: Favorite, delta: number): Promise<void> {
    const index = app.visibleList.findIndex((f) => f.id === favorite.id);
    if (index < 0) return;
    await this.moveTo(favorite, index + delta);
  }

  async moveTo(favorite: Favorite, index: number): Promise<void> {
    if (!this.canReorder) return;
    const from = app.visibleList.findIndex((f) => f.id === favorite.id);
    const target = this.clampTarget(index);
    if (from < 0 || target === from) return;
    await app.run(() => commands.moveFavoriteWithinGroup(favorite.id, target));
    app.goToPage(pageOfIndex(target, app.perPage, true));
    this.announce(target);
    await tick();
    document.querySelector<HTMLElement>(`[data-favorite-id="${CSS.escape(favorite.id)}"]`)?.focus();
  }

  get pageStep(): number {
    return this.perItems;
  }

  private announce(index: number): void {
    this.announcement = t('reorderAnnounce', index + 1, app.visibleList.length, pageOfIndex(index, app.perPage, app.arrangeable) + 1);
  }
}

export const reorder = new Reorder();

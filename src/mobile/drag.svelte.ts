/**
 * Anordnen am Telefon: Im Anordnen-Modus zieht der Finger eine Kachel sofort. Unter dem Finger
 * entsteht eine Lücke (data-slot), auf einem Gruppen-Reiter (data-group) wird verschoben. Nahe
 * am oberen oder unteren Rand rollt das Raster mit. Dieselben Befehle wie beim Ziehen im Browser.
 */
import * as commands from '../app/commands';
import { arrange, type GridEntry } from '../newtab/arrange';
import type { Favorite } from '../domain/types';
import { t } from '../i18n';
import { app } from '../newtab/state.svelte';

const EDGE_PX = 72;
const MAX_SCROLL_PX = 14;

class MobileDrag {
  active = $state<Favorite | null>(null);
  target = $state(0);
  hoverGroupId = $state<string | null>(null);
  ghost = $state({ x: 0, y: 0, size: 0 });

  /** Anordnen ist nur bei eigener Sortierung in einer Gruppe ohne Suche sinnvoll. */
  get available(): boolean {
    return app.arrangeable && app.settings.view.sort === 'manual';
  }

  readonly entries: GridEntry[] = $derived(arrange(app.visibleList, this.active?.id ?? null, this.target));

  private pointerId = -1;
  private from = 0;
  private grab = { dx: 0, dy: 0 };
  private scroller: HTMLElement | null = null;
  private lastPoint = { x: 0, y: 0 };
  private frame = 0;

  start(event: PointerEvent, fav: Favorite, tile: HTMLElement, scroller: HTMLElement | null): void {
    if (this.active || !event.isPrimary) return;
    event.preventDefault();
    const rect = tile.getBoundingClientRect();
    this.pointerId = event.pointerId;
    this.scroller = scroller;
    this.grab = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    this.ghost = { x: rect.left, y: rect.top, size: rect.width };
    this.from = app.visibleList.findIndex((f) => f.id === fav.id);
    this.target = Math.max(0, this.from);
    this.active = fav;
    this.lastPoint = { x: event.clientX, y: event.clientY };
    addEventListener('pointermove', this.onMove, { passive: false });
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onCancel);
    this.frame = requestAnimationFrame(this.autoScroll);
  }

  private onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    event.preventDefault();
    this.lastPoint = { x: event.clientX, y: event.clientY };
    this.ghost = { ...this.ghost, x: event.clientX - this.grab.dx, y: event.clientY - this.grab.dy };
    this.hitTest();
  };

  private hitTest(): void {
    const el = document.elementFromPoint(this.lastPoint.x, this.lastPoint.y) as HTMLElement | null;
    const group = el?.closest<HTMLElement>('[data-group]')?.dataset.group ?? null;
    this.hoverGroupId = group && group !== this.active?.groupId ? group : null;
    const slot = el?.closest<HTMLElement>('[data-slot]')?.dataset.slot;
    if (slot !== undefined && !this.hoverGroupId) this.target = Number(slot);
  }

  private autoScroll = (): void => {
    const box = this.scroller?.getBoundingClientRect();
    if (box && this.active) {
      const y = this.lastPoint.y;
      const speed = y < box.top + EDGE_PX ? -(box.top + EDGE_PX - y) : y > box.bottom - EDGE_PX ? y - (box.bottom - EDGE_PX) : 0;
      if (speed !== 0) {
        this.scroller!.scrollTop += Math.max(-MAX_SCROLL_PX, Math.min(MAX_SCROLL_PX, speed / 4));
        this.hitTest();
      }
    }
    if (this.active) this.frame = requestAnimationFrame(this.autoScroll);
  };

  private onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    void this.commit();
    this.cleanup();
  };

  private onCancel = (): void => this.cleanup();

  private async commit(): Promise<void> {
    const fav = this.active;
    if (!fav) return;
    const groupId = this.hoverGroupId;
    if (groupId) {
      const name = app.groups.find((g) => g.id === groupId)?.name ?? '';
      await app.run(() => commands.moveFavorites([fav.id], groupId), t('toastMovedTo', name));
    } else if (this.target !== this.from) {
      const target = this.target;
      await app.run(() => commands.moveFavoriteWithinGroup(fav.id, target));
    }
  }

  private cleanup(): void {
    cancelAnimationFrame(this.frame);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onCancel);
    this.active = null;
    this.hoverGroupId = null;
    this.pointerId = -1;
  }
}

export const drag = new MobileDrag();

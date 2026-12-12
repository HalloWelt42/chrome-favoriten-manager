/**
 * Langes Drücken für Finger und Maus: nach HOLD_MS ohne nennenswerte Bewegung gilt es als
 * langes Drücken; der folgende Klick wird geschluckt. Bewegt sich der Finger vorher, rollt
 * die Seite wie gewohnt.
 */
const HOLD_MS = 450;
const MOVE_TOLERANCE_PX = 8;

export interface LongPressOptions {
  onlong: (event: PointerEvent) => void;
  enabled?: boolean;
}

export function longpress(node: HTMLElement, options: LongPressOptions) {
  let current = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { x: number; y: number } | null = null;
  let fired = false;

  const cancel = (): void => {
    clearTimeout(timer);
    start = null;
  };
  const down = (event: PointerEvent): void => {
    if (current.enabled === false || !event.isPrimary || event.button !== 0) return;
    fired = false;
    start = { x: event.clientX, y: event.clientY };
    timer = setTimeout(() => {
      fired = true;
      start = null;
      navigator.vibrate?.(10);
      current.onlong(event);
    }, HOLD_MS);
  };
  const move = (event: PointerEvent): void => {
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
  };
  const click = (event: MouseEvent): void => {
    if (!fired) return;
    fired = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // Kein Menü des Systems (Android) über dem eigenen Blatt.
  const contextmenu = (event: Event): void => {
    if (current.enabled !== false) event.preventDefault();
  };

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', cancel);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('pointerleave', cancel);
  node.addEventListener('click', click, true);
  node.addEventListener('contextmenu', contextmenu);
  return {
    update(next: LongPressOptions) {
      current = next;
    },
    destroy() {
      cancel();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', cancel);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('pointerleave', cancel);
      node.removeEventListener('click', click, true);
      node.removeEventListener('contextmenu', contextmenu);
    }
  };
}

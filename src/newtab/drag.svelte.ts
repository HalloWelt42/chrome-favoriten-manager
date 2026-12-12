/** Welche Gruppe gerade per HTML5-Drag gezogen wird; dragover kennt die Nutzdaten nicht. Favoriten zieht reorder. */

export const DRAG_GROUP = 'application/x-favgrid-group';

class DragState {
  groupId = $state<string | null>(null);

  reset(): void {
    this.groupId = null;
  }
}

export const dragState = new DragState();

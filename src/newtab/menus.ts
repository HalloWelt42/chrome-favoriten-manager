/** Kontextmenüs für Favoriten und Gruppen. */
import * as commands from '../app/commands';
import { platform } from '../platform';
import { groupMembers } from '../domain/library';
import type { Favorite, Group } from '../domain/types';
import { favoriteName } from '../domain/views';
import { t } from '../i18n';
import type { MenuItem } from '../ui/menu.svelte';
import { toasts } from '../ui/toasts.svelte';
import { reorder } from './reorder.svelte';
import { app } from './state.svelte';

/** Ziele zum Verschieben: alle Gruppen außer der eigenen. */
export function moveMenu(fav: Favorite): MenuItem[] {
  return app.groups
    .filter((g) => g.id !== fav.groupId)
    .map<MenuItem>((g) => ({
      label: `${g.icon} ${g.name}`,
      icon: 'fa-solid fa-folder',
      run: () => app.run(() => commands.moveFavorites([fav.id], g.id), t('toastMovedTo', g.name))
    }));
}

export function favoriteMenu(fav: Favorite): MenuItem[] {
  const moveTargets = moveMenu(fav);
  const items: MenuItem[] = [
    { label: t('menuOpen'), icon: 'fa-solid fa-arrow-up-right-from-square', run: () => void (window.location.href = fav.url) },
    { label: t('menuOpenNewTab'), icon: 'fa-regular fa-window-restore', run: () => platform.openInNewTab(fav.url, true) },
    ...(platform.backgroundTabs ? [{ label: t('menuOpenBackground'), icon: 'fa-solid fa-layer-group', run: () => app.openInBackground(fav) }] : []),
    { label: t('menuCopyUrl'), icon: 'fa-regular fa-copy', run: () => copyUrl(fav.url) },
    { label: t('menuEdit'), icon: 'fa-solid fa-pen', separatorBefore: true, run: () => editFavorite(fav) },
    { label: t('menuChooseIcon'), icon: 'fa-regular fa-image', run: () => editFavorite(fav, true) }
  ];
  if (fav.icon.mode === 'auto') {
    items.push({
      label: t('menuRefreshIcon'),
      icon: 'fa-solid fa-rotate',
      title: t('menuRefreshIconTitle'),
      run: () => {
        app.autoIcons.enqueue([fav], true);
        toasts.show(t('toastIconSearchStarted'), 'info');
      }
    });
  }
  if (moveTargets.length > 0) items.push({ label: t('menuMoveTo'), icon: 'fa-solid fa-folder-open', submenu: moveTargets });
  if (reorder.canReorder) items.push({ label: t('menuPosition'), icon: 'fa-solid fa-arrows-up-down-left-right', submenu: positionMenu(fav) });
  items.push(
    fav.archivedAt === null
      ? { label: t('menuArchive'), icon: 'fa-solid fa-box-archive', title: t('menuArchiveTitle'), run: () => app.run(() => commands.archiveFavorites([fav.id]), t('toastArchived', favoriteName(fav))) }
      : { label: t('menuUnarchive'), icon: 'fa-solid fa-box-open', run: () => app.run(() => commands.unarchiveFavorites([fav.id]), t('toastUnarchived', favoriteName(fav))) },
    { label: t('menuDuplicate'), icon: 'fa-regular fa-clone', run: () => app.run(() => commands.duplicateFavorite(fav.id), t('toastDuplicated')) },
    { label: t('menuInfo'), icon: 'fa-solid fa-circle-info', run: () => void (app.dialog = { kind: 'info', favoriteId: fav.id }) },
    { label: t('menuTrash'), icon: 'fa-regular fa-trash-can', danger: true, separatorBefore: true, run: () => app.trashFavorites([fav.id]) }
  );
  return items;
}

/** Umsortieren ohne Ziehen: der Weg mit einem einfachen Klick (WCAG 2.2, 2.5.7). */
function positionMenu(fav: Favorite): MenuItem[] {
  const index = app.visibleList.findIndex((f) => f.id === fav.id);
  const last = app.visibleList.length - 1;
  const step = reorder.pageStep;
  return [
    { label: t('menuMoveFirst'), icon: 'fa-solid fa-backward-step', disabled: index <= 0, run: () => reorder.moveTo(fav, 0) },
    { label: t('menuMovePrevPage'), icon: 'fa-solid fa-backward', disabled: index < step, run: () => reorder.moveBy(fav, -step) },
    { label: t('menuMoveNextPage'), icon: 'fa-solid fa-forward', disabled: last - index < step, run: () => reorder.moveBy(fav, step) },
    { label: t('menuMoveLast'), icon: 'fa-solid fa-forward-step', disabled: index >= last, run: () => reorder.moveTo(fav, last) }
  ];
}

export function groupMenu(group: Group): MenuItem[] {
  const items: MenuItem[] = [
    { label: t('menuEditGroup'), icon: 'fa-solid fa-pen', run: () => void (app.dialog = { kind: 'group', groupId: group.id }) },
    { label: t('menuAddFavoriteHere'), icon: 'fa-solid fa-plus', run: () => void (app.dialog = { kind: 'favorite', favoriteId: null, groupId: group.id }) }
  ];
  if (!group.isDefault) {
    items.push({
      label: t('menuTrashGroup'),
      icon: 'fa-regular fa-trash-can',
      danger: true,
      separatorBefore: true,
      run: () => confirmTrashGroup(group)
    });
  }
  return items;
}

export function editFavorite(fav: Favorite, focusIcons = false): void {
  app.dialog = { kind: 'favorite', favoriteId: fav.id, groupId: fav.groupId, focusIcons };
}

export function confirmTrashGroup(group: Group): void {
  // Archivierte gehen mit der Gruppe in den Papierkorb, also mitzählen.
  const count = app.library ? groupMembers(app.library, group.id).length : 0;
  app.confirm({
    title: t('confirmTrashGroupTitle'),
    message: t('confirmTrashGroupMessage', group.name, count),
    confirmLabel: t('menuTrashGroup'),
    danger: false,
    onConfirm: () => app.trashGroup(group)
  });
}

export async function copyUrl(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toasts.show(t('toastUrlCopied'));
  } catch {
    toasts.error(t('errorGeneric'));
  }
}

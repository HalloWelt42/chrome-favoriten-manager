/**
 * Formular eines Favoriten (neu oder bearbeiten): Felder, Doppel-Hinweis, Titel von der Seite
 * und Speichern. Eine Wahrheit für den Dialog im Browser und die ganze Seite am Telefon.
 */
import * as commands from '../../app/commands';
import { fetchPageInfo } from '../../app/pageInfo';
import type { Favorite } from '../../domain/types';
import { duplicateKey, normalizeInputUrl } from '../../domain/urls';
import { t } from '../../i18n';
import { toasts } from '../../ui/toasts.svelte';
import { app } from '../state.svelte';
import { persistIconDraft, type IconDraft } from './iconDraft';

export class FavoriteForm {
  readonly existing: Favorite | null;
  url = $state('');
  alias = $state('');
  description = $state('');
  tags = $state('');
  targetGroup = $state('');
  draft = $state<IconDraft>({ kind: 'keep' });
  saving = $state(false);
  titleLoading = $state(false);

  readonly normalizedUrl = $derived(normalizeInputUrl(this.url));
  readonly duplicate = $derived.by<Favorite | null>(() => {
    if (!this.normalizedUrl || !app.library) return null;
    const key = duplicateKey(this.normalizedUrl);
    return app.library.favorites.find((f) => f.id !== this.existing?.id && duplicateKey(f.url) === key) ?? null;
  });
  readonly duplicateGroup = $derived(this.duplicate ? app.groups.find((g) => g.id === this.duplicate!.groupId) : undefined);

  /** groupId: Gruppe für einen neuen Favoriten; index: sein Platz darin (sonst ans Ende). */
  constructor(
    favoriteId: string | null,
    private readonly groupId: string,
    private readonly index?: number
  ) {
    this.existing = app.library?.favorites.find((f) => f.id === favoriteId) ?? null;
    this.url = this.existing?.url ?? '';
    this.alias = this.existing?.alias ?? '';
    this.description = this.existing?.description ?? '';
    this.tags = this.existing?.tags.join(', ') ?? '';
    this.targetGroup = this.existing?.groupId ?? groupId;
  }

  /** Name und Beschreibung von der Seite holen, wenn noch leer (nur mit Zugriff auf Webseiten). */
  async fillFromPage(): Promise<void> {
    if (!this.normalizedUrl || !app.siteAccess || this.alias.trim()) return;
    this.titleLoading = true;
    try {
      const info = await fetchPageInfo(this.normalizedUrl, new AbortController().signal);
      if (info && !this.alias.trim()) this.alias = info.title;
      if (info && !this.description.trim()) this.description = info.description;
    } finally {
      this.titleLoading = false;
    }
  }

  /** Speichert; true, wenn gespeichert (dann schließt der Aufrufer). */
  async save(): Promise<boolean> {
    const url = this.normalizedUrl;
    if (!url) {
      toasts.error(t('errorInvalidUrl'));
      return false;
    }
    const existing = this.existing;
    this.saving = true;
    try {
      // Neue Adresse mit automatischem Icon: das alte Icon gehört zur alten Seite.
      const urlChanged = !!existing && duplicateKey(existing.url) !== duplicateKey(url);
      const draft: IconDraft = urlChanged && this.draft.kind === 'keep' && existing?.icon.mode === 'auto' ? { kind: 'auto' } : this.draft;
      const icon = await persistIconDraft(draft);
      const fields = {
        url,
        alias: this.alias.trim(),
        description: this.description.trim(),
        tags: this.tags.split(',').map((s) => s.trim()).filter(Boolean),
        groupId: this.targetGroup
      };
      if (existing) {
        await commands.updateFavorite(existing.id, icon ? { ...fields, icon } : fields);
        toasts.show(t('toastFavoriteSaved'));
      } else {
        // Der Platz gilt nur in der Gruppe, aus der die Kachel kam; sonst ans Ende der neuen Gruppe.
        const at = this.targetGroup === this.groupId ? this.index : undefined;
        const created = await commands.addFavorite(icon ? { ...fields, icon } : fields, at);
        toasts.show(t('toastFavoriteAdded'));
        if (!icon) app.autoIcons.enqueue([created], true);
      }
      if (existing && draft.kind === 'auto') {
        const updated = app.library?.favorites.find((f) => f.id === existing.id);
        if (updated) app.autoIcons.enqueue([{ ...updated, icon: { mode: 'auto', ref: null, origin: null, checkedAt: null } }], true);
      }
      return true;
    } catch (error) {
      console.warn('[FavGrid]', error);
      toasts.error(t('errorGeneric'));
      return false;
    } finally {
      this.saving = false;
    }
  }
}

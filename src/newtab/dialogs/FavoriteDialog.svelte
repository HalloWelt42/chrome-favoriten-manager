<script lang="ts">
  import type { Favorite } from '../../domain/types';
  import { favoriteName } from '../../domain/views';
  import { t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { app } from '../state.svelte';
  import IconEditor from './IconEditor.svelte';
  import { FavoriteForm } from './favoriteForm.svelte';

  interface Props {
    favoriteId: string | null;
    groupId: string;
    /** Platz des neuen Favoriten in der Gruppe (Hinzufügen-Kachel einer Seite); sonst ans Ende. */
    index?: number;
    focusIcons?: boolean;
  }

  let { favoriteId, groupId, focusIcons = false, index }: Props = $props();

  // svelte-ignore state_referenced_locally
  const form = new FavoriteForm(favoriteId, groupId, index);
  const existing = form.existing;

  async function save(): Promise<void> {
    if (await form.save()) app.closeDialog();
  }

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    void save();
  }
</script>

<Dialog
  title={existing ? t('editFavorite') : t('addFavorite')}
  icon={existing ? 'fa-solid fa-pen' : 'fa-solid fa-plus'}
  width="l"
  onclose={() => app.closeDialog()}
>
  <form id="favorite-form" class="form" {onsubmit}>
    <label class="row">
      <span>{t('fieldUrl')}</span>
      <input class="input" type="text" bind:value={form.url} onblur={() => form.fillFromPage()} placeholder="https://" data-autofocus={!focusIcons || undefined} required />
    </label>
    {#if form.duplicate}
      <p class="warning">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        {t('duplicateWarning', favoriteName(form.duplicate), form.duplicateGroup?.name ?? '?')}
      </p>
    {/if}
    <label class="row">
      <span>{t('fieldName')}{#if form.titleLoading}<i class="fa-solid fa-spinner fa-spin loading" aria-hidden="true"></i>{/if}</span>
      <input class="input" type="text" bind:value={form.alias} placeholder={form.normalizedUrl ? favoriteName({ alias: '', url: form.normalizedUrl } as Favorite) : ''} />
    </label>
    <div class="two">
      <label class="row">
        <span>{t('fieldGroup')}</span>
        <select class="input" bind:value={form.targetGroup}>
          {#each app.groups as group (group.id)}
            <option value={group.id}>{group.icon} {group.name}</option>
          {/each}
        </select>
      </label>
      <label class="row" title={t('fieldTagsTitle')}>
        <span>{t('fieldTags')}</span>
        <input class="input" type="text" bind:value={form.tags} placeholder={t('fieldTagsPlaceholder')} />
      </label>
    </div>
    <label class="row">
      <span>{t('fieldDescription')}</span>
      <textarea class="input" rows="2" bind:value={form.description}></textarea>
    </label>
    <div class="row">
      <span>{t('fieldIcon')}</span>
      <IconEditor url={form.url} name={form.alias || (form.normalizedUrl ?? form.url)} current={existing?.icon ?? null} bind:draft={form.draft} autoScan={focusIcons} />
    </div>
  </form>

  {#snippet footer()}
    {#if existing}
      <Button variant="danger" icon="fa-regular fa-trash-can" onclick={() => { app.closeDialog(); void app.trashFavorites([existing.id]); }}>{t('menuTrash')}</Button>
      <span class="spacer"></span>
    {/if}
    <Button variant="ghost" onclick={() => app.closeDialog()}>{t('cancel')}</Button>
    <Button variant="primary" icon="fa-solid fa-check" busy={form.saving} onclick={save}>{t('save')}</Button>
  {/snippet}
</Dialog>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .row > span {
    color: var(--text-muted);
  }

  .two {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
  }

  .warning {
    margin: -4px 0 0;
    padding: 8px 12px;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--warning) 14%, transparent);
    color: var(--text);
  }

  .warning i {
    color: var(--warning);
    margin-right: 6px;
  }

  .loading {
    margin-left: 8px;
    color: var(--accent);
  }

  .spacer {
    flex: 1;
  }
</style>

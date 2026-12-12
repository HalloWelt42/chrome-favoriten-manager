<script lang="ts">
  /**
   * Favorit bearbeiten oder anlegen als ganze Seite: Abbrechen links, Sichern rechts. Dieselbe
   * Formularlogik (FavoriteForm) wie der Dialog im Browser.
   */
  import type { Favorite } from '../domain/types';
  import { favoriteName } from '../domain/views';
  import { t } from '../i18n';
  import IconEditor from '../newtab/dialogs/IconEditor.svelte';
  import { FavoriteForm } from '../newtab/dialogs/favoriteForm.svelte';
  import { app } from '../newtab/state.svelte';

  interface Props {
    favoriteId: string | null;
    groupId: string;
    index?: number;
    focusIcons?: boolean;
  }

  let { favoriteId, groupId, index, focusIcons = false }: Props = $props();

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

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') app.closeDialog();
  }
</script>

<svelte:window {onkeydown} />

<div class="page" role="dialog" aria-modal="true" aria-label={existing ? t('editFavorite') : t('addFavorite')}>
  <header>
    <button type="button" class="link" onclick={() => app.closeDialog()}>{t('cancel')}</button>
    <b>{t('mobileFavorite')}</b>
    <button type="submit" form="mobile-favorite-form" class="link strong" disabled={form.saving}>{t('save')}</button>
  </header>

  <form id="mobile-favorite-form" class="body" {onsubmit}>
    <div class="field">
      <span>{t('fieldIcon')}</span>
      <IconEditor url={form.url} name={form.alias || (form.normalizedUrl ?? form.url)} current={existing?.icon ?? null} bind:draft={form.draft} autoScan={focusIcons} />
    </div>
    <label class="field">
      <span>{t('fieldUrl')}</span>
      <input type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" bind:value={form.url} onblur={() => form.fillFromPage()} placeholder="https://" required />
    </label>
    {#if form.duplicate}
      <p class="warning">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        {t('duplicateWarning', favoriteName(form.duplicate), form.duplicateGroup?.name ?? '?')}
      </p>
    {/if}
    <label class="field">
      <span>{t('fieldName')}{#if form.titleLoading}<i class="fa-solid fa-spinner fa-spin loading" aria-hidden="true"></i>{/if}</span>
      <input type="text" bind:value={form.alias} placeholder={form.normalizedUrl ? favoriteName({ alias: '', url: form.normalizedUrl } as Favorite) : ''} />
    </label>
    <label class="field">
      <span>{t('fieldGroup')}</span>
      <select bind:value={form.targetGroup}>
        {#each app.groups as group (group.id)}
          <option value={group.id}>{group.icon} {group.name}</option>
        {/each}
      </select>
    </label>
    <label class="field">
      <span>{t('fieldTags')}</span>
      <input type="text" autocapitalize="off" bind:value={form.tags} placeholder={t('fieldTagsPlaceholder')} />
    </label>
    <label class="field">
      <span>{t('fieldDescription')}</span>
      <textarea rows="3" bind:value={form.description}></textarea>
    </label>
    {#if existing}
      <button type="button" class="trash" onclick={() => { app.closeDialog(); void app.trashFavorites([existing.id]); }}>
        <i class="fa-regular fa-trash-can" aria-hidden="true"></i>{t('menuTrash')}
      </button>
    {/if}
  </form>
</div>

<style>
  .page {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    background: var(--bg-page);
  }

  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: max(8px, env(safe-area-inset-top)) 8px 8px;
    border-bottom: 1px solid var(--line);
    background: var(--panel);
  }

  header b {
    font-size: var(--fs-large);
  }

  .link {
    justify-self: start;
    min-height: 44px;
    padding: 0 10px;
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
  }

  .link.strong {
    justify-self: end;
    min-height: 38px;
    padding: 0 14px;
    border-radius: var(--radius-s);
    background: var(--accent);
    color: var(--accent-contrast);
    font-weight: 700;
  }

  .link:disabled {
    opacity: 0.5;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px 14px max(24px, env(safe-area-inset-bottom));
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .field > span {
    color: var(--text-muted);
    font-size: var(--fs-small);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  /* 16px und mehr: iOS vergrößert die Seite sonst beim Tippen ins Feld. */
  input,
  select,
  textarea {
    width: 100%;
    min-height: 46px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: max(16px, var(--fs-base));
  }

  textarea {
    resize: vertical;
  }

  .warning {
    margin: -6px 0 0;
    padding: 8px 12px;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--warning) 14%, transparent);
  }

  .warning i {
    margin-right: 6px;
    color: var(--warning);
  }

  .loading {
    margin-left: 8px;
    color: var(--accent);
  }

  .trash {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    margin-top: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: none;
    color: var(--danger);
    font: inherit;
  }
</style>

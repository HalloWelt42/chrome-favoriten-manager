<script lang="ts">
  /**
   * Papierkorb am Telefon (Seite unter Mehr): Gelöschtes als Zeilen, je Zeile Zurücklegen; Leeren fragt vorher und
   * nennt die Folgen. Auch danach bleibt alles über die Sicherungsstände erreichbar.
   */
  import * as commands from '../app/commands';
  import { trashedFavoriteCount } from '../domain/library';
  import { favoriteName } from '../domain/views';
  import { formatDateTime, formatNumber, t } from '../i18n';
  import { app } from '../newtab/state.svelte';
  import FavIcon from '../ui/FavIcon.svelte';
  import { toasts } from '../ui/toasts.svelte';
  import Group from './Group.svelte';
  import Row from './Row.svelte';
  import { mobile } from './ui.svelte';

  const STEP = 50;

  let shown = $state(STEP);

  const entries = $derived(app.library?.trash ?? []);
  const visible = $derived(entries.slice(0, shown));
  const groupNames = $derived(new Map(app.groups.map((g) => [g.id, `${g.icon} ${g.name}`])));

  async function restore(id: string): Promise<void> {
    const count = await app.run(() => commands.restoreFromTrash([id]));
    if (count !== undefined) toasts.show(t('toastRestoredCount', count));
  }

  function confirmPurgeAll(): void {
    app.confirm({
      title: t('purgeAll'),
      message: t('purgeAllConfirm', formatNumber(entries.length)),
      confirmLabel: t('purgeConfirmButton'),
      danger: true,
      onConfirm: async () => {
        const removed = await app.run(() => commands.purgeTrash('all'));
        if (removed !== undefined) toasts.show(t('toastPurged', removed));
      }
    });
  }
</script>

<p class="hinweis">{t('trashIntro')}</p>
<Group>
  <Row icon="fa-solid fa-clock-rotate-left" label={t('snapshotsTitle')} chevron onclick={() => (mobile.page = 'snapshots')} />
</Group>

{#if entries.length === 0}
  <p class="leer"><i class="fa-regular fa-face-smile" aria-hidden="true"></i>{t('trashEmpty')}</p>
{:else}
  <Group>
    {#each visible as entry (entry.id)}
      {@const name = entry.kind === 'favorite' ? favoriteName(entry.favorite) : t('trashGroupEntry', entry.group.name)}
      {@const where = entry.kind === 'favorite' ? (groupNames.get(entry.favorite.groupId) ?? t('trashGroupGone')) : t('trashGroupCount', trashedFavoriteCount(entry))}
      <Row label={name} meta={`${where} · ${formatDateTime(entry.deletedAt)}${entry.removedBySync ? ` · ${t('trashRemovedBySync')}` : ''}`}>
        {#snippet leading()}
          {#if entry.kind === 'favorite'}
            <span class="bild"><FavIcon iconRef={entry.favorite.icon.ref} {name} seed={entry.favorite.url} /></span>
          {:else}
            <span class="emoji">{entry.group.icon}</span>
          {/if}
        {/snippet}
        {#snippet trailing()}
          <button type="button" class="rund" aria-label={t('restore')} title={t('restoreTitle')} onclick={() => restore(entry.id)}>
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          </button>
        {/snippet}
      </Row>
    {/each}
    {#if entries.length > shown}
      <Row icon="fa-solid fa-angles-down" label={t('mobileShowMore', formatNumber(Math.min(STEP, entries.length - shown)))} onclick={() => (shown += STEP)} />
    {/if}
  </Group>

  <Group>
    <Row icon="fa-solid fa-fire" label={t('purgeAll')} danger onclick={confirmPurgeAll} />
  </Group>
{/if}

<style>
  .hinweis {
    margin: 0;
    padding: 12px 4px 0;
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  .leer {
    display: grid;
    justify-items: center;
    gap: 10px;
    margin: 32px 0;
    color: var(--text-muted);
  }

  .leer i {
    font-size: 30px;
  }

  .bild {
    display: flex;
    width: 26px;
    height: 26px;
    --fav-icon-size: 26px;
  }

  .emoji {
    font-size: 20px;
  }

  .rund {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text-muted);
    font-size: 15px;
  }
</style>

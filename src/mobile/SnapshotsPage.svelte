<script lang="ts">
  /**
   * Sicherungsstände am Telefon (Seite unter Mehr): automatisch angelegte Kopien der ganzen Sammlung als Zeilen.
   * Zurückholen fragt vorher; der jetzige Stand wird dabei selbst gesichert, es geht also nichts verloren.
   */
  import { onMount } from 'svelte';
  import * as commands from '../app/commands';
  import { listSnapshots, type SnapshotInfo } from '../data/snapshots';
  import { formatBytes, formatDateTime, formatNumber, t } from '../i18n';
  import { snapshotReason } from '../newtab/snapshotLabels';
  import { app } from '../newtab/state.svelte';
  import { toasts } from '../ui/toasts.svelte';
  import Group from './Group.svelte';
  import Row from './Row.svelte';

  const STEP = 25;

  let snapshots = $state<SnapshotInfo[] | null>(null);
  let shown = $state(STEP);
  let busy = $state(false);

  const visible = $derived((snapshots ?? []).slice(0, shown));

  async function reload(): Promise<void> {
    snapshots = await listSnapshots();
  }

  onMount(() => {
    void reload();
  });

  async function createNow(): Promise<void> {
    busy = true;
    await app.run(() => commands.createManualSnapshot(), t('toastSnapshotCreated'));
    busy = false;
    await reload();
  }

  function confirmRestore(snap: SnapshotInfo): void {
    app.confirm({
      title: t('mobileSnapshotRestore', formatDateTime(snap.createdAt)),
      message: `${t('snapshotCounts', formatNumber(snap.favoriteCount), snap.groupCount)}. ${t('snapshotsIntro')}`,
      confirmLabel: t('snapshotRestoreConfirm'),
      danger: false,
      onConfirm: async () => {
        busy = true;
        const result = await app.run(() => commands.restoreSnapshot(snap.id));
        busy = false;
        if (result) {
          toasts.show(t('toastSnapshotRestored'));
          app.selectGroup(app.groups[0]?.id ?? '', false);
          await reload();
        }
      }
    });
  }
</script>

<p class="hinweis">{t('snapshotsIntro')}</p>
<Group>
  <Row icon="fa-solid fa-camera" label={t('snapshotNow')} disabled={busy} onclick={createNow} />
</Group>

{#if snapshots === null}
  <p class="leer"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i></p>
{:else if snapshots.length === 0}
  <p class="leer">{t('snapshotsEmpty')}</p>
{:else}
  <Group>
    {#each visible as snap (snap.id)}
      <Row
        icon={snap.reason === 'auto' ? 'fa-regular fa-clock' : 'fa-solid fa-clock-rotate-left'}
        label={formatDateTime(snap.createdAt)}
        meta={`${snapshotReason(snap.reason)} · ${t('snapshotCounts', formatNumber(snap.favoriteCount), snap.groupCount)} · ${formatBytes(snap.bytes)}`}
      >
        {#snippet trailing()}
          <button type="button" class="rund" aria-label={t('restore')} title={t('snapshotRestoreTitle')} disabled={busy} onclick={() => confirmRestore(snap)}>
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          </button>
        {/snippet}
      </Row>
    {/each}
    {#if snapshots.length > shown}
      <Row icon="fa-solid fa-angles-down" label={t('mobileShowMore', formatNumber(Math.min(STEP, snapshots.length - shown)))} onclick={() => (shown += STEP)} />
    {/if}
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
    margin: 32px 0;
    color: var(--text-muted);
    text-align: center;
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

  .rund:disabled {
    opacity: 0.5;
  }
</style>

<script lang="ts">
  /**
   * Reiter "Mehr" als gruppierte Zeilen wie in den Appkern-Apps: Sync, Favoriten (Papierkorb, Archiv, Sicherungen) und
   * Ansicht. Die Unterseiten (Titel und Zurück im Kopf) zeigen Sync als eigene Telefonseite.
   */
  import { appVersion } from '../app/services';
  import { formatNumber, t } from '../i18n';
  import { saveBackupFile } from '../newtab/backup';
  import AboutSection from '../newtab/settings/AboutSection.svelte';
  import AppearanceSection from '../newtab/settings/AppearanceSection.svelte';
  import LabelsSection from '../newtab/settings/LabelsSection.svelte';
    import TilesSection from '../newtab/settings/TilesSection.svelte';
  import { hostOf, relativeTime, syncView } from '../newtab/syncState.svelte';
  import { app } from '../newtab/state.svelte';
  import Group from './Group.svelte';
  import Row from './Row.svelte';
  import SnapshotsPage from './SnapshotsPage.svelte';
  import SyncPage from './SyncPage.svelte';
  import TrashPage from './TrashPage.svelte';
  import { mobile } from './ui.svelte';


  const archived = $derived(app.library?.favorites.filter((f) => f.archivedAt !== null).length ?? 0);

  let running = $state(false);
  let backingUp = $state(false);

  async function syncNow(): Promise<void> {
    running = true;
    try {
      await syncView.runNow();
    } finally {
      running = false;
    }
  }

  async function backup(): Promise<void> {
    backingUp = true;
    await saveBackupFile();
    backingUp = false;
  }
</script>

{#if mobile.page}
  <div class="scroller">
    {#if mobile.page === 'sync'}
      <SyncPage />
    {:else if mobile.page === 'trash'}
      <TrashPage />
    {:else if mobile.page === 'snapshots'}
      <SnapshotsPage />
    {:else if mobile.page === 'appearance'}
      <AppearanceSection phone />
    {:else if mobile.page === 'labels'}
      <LabelsSection />
      <TilesSection />
    {:else if mobile.page === 'about'}
      <AboutSection />
    {/if}
  </div>
{:else}
  <div class="scroller">
    <Group title={t('sectionSync')}>
      <div class="status {syncView.lamp}">
        <span class="lamp" aria-hidden="true"></span>
        <span class="text">
          <b>{syncView.connection ? hostOf(syncView.connection.url) : t('sectionSync')}</b>
          <small>{t('syncE2eTitle')} · {syncView.lamp === 'waiting' ? relativeTime(syncView.status.lastSuccess, syncView.now) : syncView.shortLabel}</small>
        </span>
        {#if syncView.connection}
          <button type="button" class="now" data-action="sync-now" disabled={running} title={t('syncNowTitle')} onclick={syncNow}>
            <i class="fa-solid fa-rotate" class:fa-spin={running} aria-hidden="true"></i>{t('syncNow')}
          </button>
        {/if}
      </div>
      {#if syncView.connection}
        {#if syncView.review}
          <Row icon="fa-solid fa-inbox" label={t('reviewOpen', formatNumber(syncView.waiting))} notice chevron onclick={() => (app.dialog = { kind: 'syncReview' })} />
        {/if}
        <Row icon="fa-solid fa-mobile-screen" label={t('mobileSyncManage')} chevron onclick={() => (mobile.page = 'sync')} />
      {:else}
        <Row icon="fa-solid fa-rotate" label={t('syncSetup')} chevron onclick={() => (app.dialog = { kind: 'syncSetup' })} />
      {/if}
    </Group>

    <Group title={t('mobileFavorites')}>
      <Row icon="fa-regular fa-trash-can" label={t('trashTitle')} value={formatNumber(app.trashCount)} chevron onclick={() => (mobile.page = 'trash')} />
      <Row icon="fa-solid fa-box-archive" label={t('filterArchived')} value={formatNumber(archived)} chevron onclick={() => { mobile.more = false; app.selectLibrary('archived'); }} />
      <Row icon="fa-solid fa-clock-rotate-left" label={t('snapshotsTitle')} chevron onclick={() => (mobile.page = 'snapshots')} />
      <Row icon="fa-solid fa-download" label={t('mobileBackup')} disabled={backingUp} onclick={backup} />
    </Group>

    <Group title={t('mobileView')}>
      <Row icon="fa-solid fa-palette" label={t('mobileAccentBackground')} chevron onclick={() => (mobile.page = 'appearance')} />
      <Row icon="fa-solid fa-font" label={t('mobileLabelsTiles')} chevron onclick={() => (mobile.page = 'labels')} />
      <Row icon="fa-solid fa-circle-info" label={t('mobileAbout')} value={appVersion()} chevron onclick={() => (mobile.page = 'about')} />
    </Group>
  </div>
{/if}

<style>
  .scroller {
    height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 var(--rahmen-rand) var(--rahmen-rand);
  }

  .status {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    min-height: 60px;
    padding: 8px 12px;
  }

  .lamp {
    justify-self: center;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--text-faint);
  }

  /* Ein wartender Schub ändert nichts an der Verbindung: sie steht. */
  .ok .lamp,
  .waiting .lamp {
    background: var(--success);
  }

  .running .lamp {
    background: var(--warning);
  }

  .error .lamp {
    background: var(--danger);
  }

  .text {
    display: grid;
    min-width: 0;
  }

  .text b,
  .text small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text small {
    color: var(--text-faint);
  }

  .now {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 40px;
    padding: 0 14px;
    border: none;
    border-radius: var(--radius-s);
    background: var(--accent);
    color: var(--accent-contrast);
    font: inherit;
    font-weight: 600;
  }

  .status + :global(.row) {
    border-top: 1px solid var(--line);
  }
</style>

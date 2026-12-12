<script lang="ts">
  /**
   * Reiter "Mehr": Sync oben als Karte, darunter Favoriten (Papierkorb, Archiv, Sicherungen) und
   * Ansicht. Unterseiten zeigen dieselben Einstellungsabschnitte wie der Browser.
   */
  import { appVersion, sync } from '../app/services';
  import { formatNumber, t } from '../i18n';
  import { saveBackupFile } from '../newtab/backup';
  import AboutSection from '../newtab/settings/AboutSection.svelte';
  import AppearanceSection from '../newtab/settings/AppearanceSection.svelte';
  import LabelsSection from '../newtab/settings/LabelsSection.svelte';
  import SyncSection from '../newtab/settings/SyncSection.svelte';
  import TilesSection from '../newtab/settings/TilesSection.svelte';
  import { hostOf, relativeTime, syncView } from '../newtab/syncState.svelte';
  import { app } from '../newtab/state.svelte';
  import Row from './Row.svelte';
  import { mobile, type Page } from './ui.svelte';

  const PAGE_TITLES: Record<Page, string> = {
    sync: t('sectionSync'),
    appearance: t('mobileAccentBackground'),
    labels: t('mobileLabelsTiles'),
    about: t('mobileAbout')
  };

  const archived = $derived(app.library?.favorites.filter((f) => f.archivedAt !== null).length ?? 0);
  const total = $derived(app.library?.favorites.length ?? 0);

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

  function confirmDisconnect(): void {
    app.confirm({
      title: t('syncDisconnectTitle'),
      message: t('syncDisconnectText'),
      confirmLabel: t('syncDisconnect'),
      danger: false,
      onConfirm: () => app.run(() => sync.disconnect())
    });
  }

  async function backup(): Promise<void> {
    backingUp = true;
    await saveBackupFile();
    backingUp = false;
  }
</script>

{#if mobile.page}
  <div class="sub">
    <header>
      <button type="button" class="back" onclick={() => (mobile.page = null)}><i class="fa-solid fa-chevron-left" aria-hidden="true"></i>{t('mobileMore')}</button>
      <b>{PAGE_TITLES[mobile.page]}</b>
    </header>
    <div class="content">
      {#if mobile.page === 'sync'}
        <SyncSection />
      {:else if mobile.page === 'appearance'}
        <AppearanceSection phone />
      {:else if mobile.page === 'labels'}
        <LabelsSection />
        <TilesSection />
      {:else if mobile.page === 'about'}
        <AboutSection />
      {/if}
    </div>
  </div>
{:else}
  <div class="scroller">
    <h2>{t('mobileMore')}</h2>

    <section class="card sync {syncView.lamp}">
      <div class="status">
        <span class="lamp" aria-hidden="true"></span>
        <span class="text">
          <b>{syncView.connection ? hostOf(syncView.connection.url) : t('sectionSync')}</b>
          <small>{t('syncE2eTitle')} · {syncView.lamp === 'waiting' ? relativeTime(syncView.status.lastSuccess, syncView.now) : syncView.shortLabel} · {t('favoritesCount', formatNumber(total))}</small>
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
        <Row icon="fa-solid fa-mobile-screen" label={t('mobileDevices')} chevron onclick={() => (mobile.page = 'sync')} />
        <Row icon="fa-solid fa-key" label={t('syncChangeKey')} chevron onclick={() => (mobile.page = 'sync')} />
        <Row icon="fa-solid fa-link-slash" label={t('mobileDisconnect')} onclick={confirmDisconnect} />
      {:else}
        <Row icon="fa-solid fa-rotate" label={t('syncSetup')} chevron onclick={() => (app.dialog = { kind: 'syncSetup' })} />
      {/if}
    </section>

    <h3>{t('mobileFavorites')}</h3>
    <section class="card">
      <Row icon="fa-regular fa-trash-can" label={t('trashTitle')} value={formatNumber(app.trashCount)} chevron onclick={() => (app.dialog = { kind: 'trash' })} />
      <Row icon="fa-solid fa-box-archive" label={t('filterArchived')} value={formatNumber(archived)} chevron onclick={() => { mobile.more = false; app.selectLibrary('archived'); }} />
      <Row icon="fa-solid fa-clock-rotate-left" label={t('snapshotsTitle')} chevron onclick={() => (app.dialog = { kind: 'snapshots' })} />
      <Row icon="fa-solid fa-download" label={t('mobileBackup')} disabled={backingUp} onclick={backup} />
    </section>

    <h3>{t('mobileView')}</h3>
    <section class="card">
      <Row icon="fa-solid fa-palette" label={t('mobileAccentBackground')} chevron onclick={() => (mobile.page = 'appearance')} />
      <Row icon="fa-solid fa-font" label={t('mobileLabelsTiles')} chevron onclick={() => (mobile.page = 'labels')} />
      <Row icon="fa-solid fa-circle-info" label={t('mobileAbout')} value={appVersion()} chevron onclick={() => (mobile.page = 'about')} />
    </section>
  </div>
{/if}

<style>
  .scroller,
  .content {
    height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 12px 24px;
  }

  h2 {
    margin: 8px 4px 14px;
    font-size: var(--fs-title);
  }

  h3 {
    margin: 18px 6px 6px;
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .card {
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-m);
    background: var(--surface);
    backdrop-filter: var(--glass);
  }

  .status {
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 8px 6px 8px 10px;
  }

  .lamp {
    justify-self: center;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--text-faint);
  }

  /* Ein wartender Schub ändert nichts an der Verbindung: sie steht. */
  .sync.ok .lamp,
  .sync.waiting .lamp {
    background: var(--success);
  }

  .sync.running .lamp {
    background: var(--warning);
  }

  .sync.error .lamp {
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

  .sub {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100%;
  }

  .sub header {
    display: grid;
    grid-template-columns: 1fr minmax(0, auto) 1fr;
    align-items: center;
    /* Der App-Kopf fehlt auf Unterseiten: Zurück muss unter der Statusleiste liegen, sonst ist es nicht tippbar. */
    padding: max(8px, env(safe-area-inset-top)) 8px 6px;
  }

  .sub header b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-large);
  }

  .back {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 8px;
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
  }
</style>

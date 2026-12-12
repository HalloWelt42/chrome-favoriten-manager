<script lang="ts">
  /**
   * Sync am Telefon (Seite unter Mehr): Zustand, Geräte, Schlüssel und Verbindung als gruppierte Zeilen wie in den
   * Appkern-Apps. Logik und Zustand in SyncPanel, derselben Wahrheit wie die Einstellungen im Browser.
   */
  import { formatBytes, formatDateTime, formatNumber, t } from '../i18n';
  import { app } from '../newtab/state.svelte';
  import { MIN_PASSPHRASE, SyncPanel } from '../newtab/syncPanel.svelte';
  import { hostOf, relativeTime, syncErrorText, syncView } from '../newtab/syncState.svelte';
  import Group from './Group.svelte';
  import Row from './Row.svelte';

  const panel = new SyncPanel();
  panel.track();

  const connection = $derived(syncView.connection);
  const status = $derived(syncView.status);
  const last = $derived(status.lastResult);
</script>

{#if !connection}
  <Group>
    <Row icon="fa-solid fa-rotate" label={t('syncSetup')} meta={t('syncIntro')} chevron onclick={() => (app.dialog = { kind: 'syncSetup' })} />
  </Group>
{:else}
  <Group title={t('sectionSync')}>
    <Row icon="fa-solid fa-server" label={hostOf(connection.url)} meta={`${t('syncE2eTitle')} · ${relativeTime(status.lastSuccess, syncView.now)}`}>
      {#snippet trailing()}
        <button type="button" class="knopf akzent" data-action="sync-now" disabled={status.running} title={t('syncNowTitle')} onclick={() => syncView.runNow()}>
          <i class="fa-solid fa-rotate" class:fa-spin={status.running} aria-hidden="true"></i>{t('syncNow')}
        </button>
      {/snippet}
    </Row>
    {#if status.lastError}
      <Row icon="fa-solid fa-triangle-exclamation" label={syncErrorText(status.lastError.code)} notice onclick={status.lastError.code === 'permission' ? () => panel.allowAgain() : undefined} />
    {/if}
    {#if last?.imagesTooLarge}
      <Row icon="fa-solid fa-triangle-exclamation" label={t('syncImagesTooLarge', last.imagesTooLarge, panel.imageLimit ? formatBytes(panel.imageLimit) : '-')} notice />
    {/if}
    <Row icon="fa-regular fa-star" label={t('mobileSyncedFavorites')} value={formatNumber(app.library?.favorites.length ?? 0)} />
    <Row icon="fa-solid fa-hard-drive" label={t('mobileServerStorage')} value={panel.usage ? t('mobileStorageOf', formatBytes(panel.usage.bytes), formatBytes(panel.usage.grenze)) : '-'} />
    {#if last}
      <Row icon="fa-solid fa-arrows-rotate" label={t('mobileLastRun')} meta={t('syncLastResult', last.received, last.sent, last.imagesIn, last.imagesOut)} />
    {/if}
  </Group>

  <Group title={t('syncDevices')}>
    {#each panel.devices as d (d.id)}
      {#if panel.renaming?.id === d.id}
        <form class="eingabe" onsubmit={(e) => { e.preventDefault(); void panel.saveRename(); }}>
          <input type="text" maxlength="80" bind:value={panel.renaming.name} aria-label={t('syncRename')} />
          <button type="button" class="knopf" onclick={() => (panel.renaming = null)}>{t('cancel')}</button>
          <button type="submit" class="knopf akzent" disabled={panel.busy}>{t('save')}</button>
        </form>
      {:else}
        <Row
          icon={d.dieses ? 'fa-solid fa-mobile-screen' : 'fa-solid fa-laptop'}
          label={d.name}
          meta={d.dieses ? `${t('syncThisDevice')} · ${relativeTime(d.zuletzt, syncView.now)}` : relativeTime(d.zuletzt, syncView.now)}
          title={formatDateTime(d.zuletzt)}
        >
          {#snippet trailing()}
            {#if d.dieses}
              <button type="button" class="rund" aria-label={t('syncRename')} title={t('syncRename')} onclick={() => (panel.renaming = { id: d.id, name: d.name })}>
                <i class="fa-solid fa-pen" aria-hidden="true"></i>
              </button>
            {:else}
              <button type="button" class="rund gefahr" aria-label={t('syncDeviceRemove')} title={t('syncDeviceRemove')} onclick={() => panel.confirmRemove(d)}>
                <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
              </button>
            {/if}
          {/snippet}
        </Row>
      {/if}
    {/each}
    {#if panel.pairing}
      <div class="code">
        <code data-pairing-code>{panel.pairing.code.replace(/(.{4})(.{4})/, '$1-$2')}</code>
        <small>{t('syncAddDeviceText', formatDateTime(panel.pairing.gueltig_bis))}</small>
      </div>
    {:else}
      <Row icon="fa-solid fa-qrcode" label={t('syncAddDevice')} disabled={panel.busy} onclick={() => panel.addDevice()} />
    {/if}
  </Group>

  <Group title={t('mobileConnection')}>
    {#if panel.newPass !== null}
      <form class="eingabe" onsubmit={(e) => { e.preventDefault(); void panel.savePassphrase(); }}>
        <input type="password" autocomplete="new-password" placeholder={t('syncPassphrase')} bind:value={panel.newPass} />
        <button type="button" class="knopf" onclick={() => (panel.newPass = null)}>{t('cancel')}</button>
        <button type="submit" class="knopf akzent" disabled={panel.busy || panel.newPass.length < MIN_PASSPHRASE}>{t('save')}</button>
        {#if panel.newPass && panel.newPass.length < MIN_PASSPHRASE}<small>{t('syncPassphraseTooShort')}</small>{/if}
      </form>
    {:else}
      <Row icon="fa-solid fa-key" label={t('syncChangeKey')} onclick={() => (panel.newPass = '')} />
    {/if}
    <Row icon="fa-solid fa-link-slash" label={t('mobileDisconnect')} onclick={() => panel.confirmDisconnect()} />
    <Row icon="fa-regular fa-trash-can" label={t('syncDeleteRemote')} danger onclick={() => panel.confirmDeleteRemote()} />
  </Group>
{/if}

<style>
  .knopf {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-small);
    font-weight: 600;
    white-space: nowrap;
  }

  .knopf.akzent {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .knopf:disabled {
    opacity: 0.5;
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

  .rund.gefahr {
    color: var(--danger);
  }

  .eingabe {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
  }

  .eingabe input {
    min-width: 0;
    height: 40px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
  }

  .eingabe small {
    grid-column: 1 / -1;
    color: var(--warning);
  }

  .code {
    display: grid;
    gap: 6px;
    padding: 12px;
    border-top: 1px solid var(--line);
  }

  .code code {
    font-size: 28px;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .code small {
    color: var(--text-faint);
    font-size: var(--fs-small);
  }

  :global(.row) + .eingabe,
  .eingabe + :global(.row) {
    border-top: 1px solid var(--line);
  }
</style>

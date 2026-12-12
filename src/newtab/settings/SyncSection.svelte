<script lang="ts">
  /**
   * Sync im Browser: ohne Verbindung die Einladung zum Einrichten, mit Verbindung Zustand, Geräte und
   * Verwaltung. Logik und Zustand in SyncPanel (dieselbe Wahrheit wie die Sync-Seite am Telefon).
   */
  import { formatBytes, formatDateTime, formatNumber, t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import { app } from '../state.svelte';
  import { MIN_PASSPHRASE, SyncPanel } from '../syncPanel.svelte';
  import { hostOf, relativeTime, syncErrorText, syncView } from '../syncState.svelte';

  const panel = new SyncPanel();
  panel.track();

  const connection = $derived(syncView.connection);
  const status = $derived(syncView.status);
</script>

<h3 class="settings-heading">{t('sectionSync')}</h3>
{#if !connection}
  <p class="hint">{t('syncIntro')}</p>
  <div class="settings-actions">
    <Button variant="primary" icon="fa-solid fa-rotate" onclick={() => (app.dialog = { kind: 'syncSetup' })}>{t('syncSetup')}</Button>
  </div>
{:else}
  <div class="head {syncView.lamp}">
    <span class="badge"><i class="fa-solid fa-server" aria-hidden="true"></i><span class="lamp" aria-hidden="true"></span></span>
    <span class="what">
      <b>{t('syncWith', hostOf(connection.url))}</b>
      <small>{t('syncWithMeta', relativeTime(status.lastSuccess, syncView.now))}</small>
    </span>
    <Button variant="primary" icon="fa-solid fa-rotate" title={t('syncNowTitle')} busy={status.running} onclick={() => syncView.runNow()}>{t('syncNow')}</Button>
  </div>

  {#if status.lastError}
    <p class="problem" role="alert">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      {syncErrorText(status.lastError.code)}
      {#if status.lastError.code === 'permission'}<Button variant="ghost" onclick={() => panel.allowAgain()}>{t('syncAllowAgain')}</Button>{/if}
    </p>
  {/if}

  <div class="stats">
    <div><b>{formatNumber(app.library?.favorites.length ?? 0)}</b><small>{t('syncStatFavorites')}</small></div>
    <div><b>{panel.usage ? formatBytes(panel.usage.bytes) : '-'}</b><small>{t('syncStatStorage', panel.usage ? formatBytes(panel.usage.grenze) : '-')}</small></div>
    <div><b>{formatNumber(panel.devices.length)}</b><small>{t('syncStatDevices')}</small></div>
  </div>
  {#if status.lastResult}
    <p class="hint">{t('syncLastResult', status.lastResult.received, status.lastResult.sent, status.lastResult.imagesIn, status.lastResult.imagesOut)}</p>
    {#if status.lastResult.imagesTooLarge}
      <p class="problem">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        {t('syncImagesTooLarge', status.lastResult.imagesTooLarge, panel.imageLimit ? formatBytes(panel.imageLimit) : '-')}
      </p>
    {/if}
  {/if}

  <h4 class="sub">{t('syncDevices')}</h4>
  <ul class="devices">
    {#each panel.devices as d (d.id)}
      <li>
        <i class="fa-solid fa-laptop" aria-hidden="true"></i>
        {#if panel.renaming?.id === d.id}
          <input class="input" type="text" maxlength="80" bind:value={panel.renaming.name} onkeydown={(e) => e.key === 'Enter' && panel.saveRename()} />
          <Button variant="primary" busy={panel.busy} onclick={() => panel.saveRename()}>{t('save')}</Button>
        {:else}
          <span class="name"><b>{d.name}</b>{#if d.dieses}<small>{t('syncThisDevice')}</small>{/if}</span>
          <span class="seen" title={formatDateTime(d.zuletzt)}>{relativeTime(d.zuletzt, syncView.now)}</span>
          {#if d.dieses}
            <Button variant="ghost" onclick={() => (panel.renaming = { id: d.id, name: d.name })}>{t('syncRename')}</Button>
          {:else}
            <Button variant="ghost" onclick={() => panel.confirmRemove(d)}>{t('syncDeviceRemove')}</Button>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>

  {#if panel.pairing}
    <div class="pairing">
      <code data-pairing-code>{panel.pairing.code.replace(/(.{4})(.{4})/, '$1-$2')}</code>
      <p>{t('syncAddDeviceText', formatDateTime(panel.pairing.gueltig_bis))}</p>
    </div>
  {/if}

  {#if panel.newPass !== null}
    <div class="pairing">
      <input class="input" type="password" autocomplete="new-password" placeholder={t('syncPassphrase')} bind:value={panel.newPass} />
      {#if panel.newPass && panel.newPass.length < MIN_PASSPHRASE}<p>{t('syncPassphraseTooShort')}</p>{/if}
      <div class="settings-actions">
        <Button variant="ghost" onclick={() => (panel.newPass = null)}>{t('cancel')}</Button>
        <Button variant="primary" busy={panel.busy} disabled={panel.newPass.length < MIN_PASSPHRASE} onclick={() => panel.savePassphrase()}>{t('save')}</Button>
      </div>
    </div>
  {/if}

  <div class="settings-actions">
    <Button icon="fa-solid fa-qrcode" busy={panel.busy} onclick={() => panel.addDevice()}>{t('syncAddDevice')}</Button>
    <Button icon="fa-solid fa-key" onclick={() => (panel.newPass = '')}>{t('syncChangeKey')}</Button>
    <Button icon="fa-solid fa-link-slash" onclick={() => panel.confirmDisconnect()}>{t('syncDisconnect')}</Button>
  </div>
  <div class="settings-actions">
    <Button variant="danger" icon="fa-solid fa-trash" onclick={() => panel.confirmDeleteRemote()}>{t('syncDeleteRemote')}</Button>
  </div>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
  }

  .badge {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.6em;
    height: 2.6em;
    border-radius: var(--radius-s);
    background: var(--surface-select);
  }

  .lamp {
    position: absolute;
    top: -3px;
    right: -3px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--text-faint);
  }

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

  .what {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .what b {
    overflow-wrap: anywhere;
  }

  small {
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .problem {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    color: var(--danger);
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin: 10px 0 4px;
  }

  .stats div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
  }

  .stats b {
    font-size: var(--fs-large);
    font-variant-numeric: tabular-nums;
  }

  .sub {
    margin: 16px 0 6px;
    color: var(--text-muted);
    font-size: var(--fs-small);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .devices {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .devices li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }

  .devices li > i {
    color: var(--text-muted);
  }

  .devices .input {
    flex: 1;
    min-width: 0;
  }

  .name {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
  }

  .seen {
    color: var(--text-muted);
    font-size: var(--fs-small);
    white-space: nowrap;
  }

  .pairing {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 12px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
  }

  .pairing code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1.6em;
    letter-spacing: 0.12em;
  }

  .pairing p {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }
</style>

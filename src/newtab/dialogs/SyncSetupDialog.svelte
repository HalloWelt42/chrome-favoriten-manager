<script lang="ts">
  /**
   * Sync einrichten in vier Schritten: Weg (Server und Art), Schlüssel, Freigabe, erster
   * Abgleich. Nichts verlässt das Gerät vor der Zustimmung im dritten Schritt. Beim Beitreten
   * wird das Gerät im zweiten Schritt gekoppelt; wer danach abbricht, meldet es wieder ab.
   */
  import { sync } from '../../app/services';
  import { platform } from '../../platform';
  import { libraryRefs } from '../../data/snapshots';
  import { formatNumber, t, uiLanguage } from '../../i18n';
  import { errorCode, type PendingJoin } from '../../sync/service';
  import { normalizeServerUrl, type ServerInfo } from '../../sync/transport';
  import { createVault, type NewVault } from '../../sync/vault';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { downloadText } from '../../ui/download';
  import { app } from '../state.svelte';
  import { defaultDeviceName, hostOf, syncErrorText } from '../syncState.svelte';

  type Step = 'way' | 'key' | 'consent' | 'done';
  const STEPS: { id: Step; label: string }[] = [
    { id: 'way', label: t('syncStepWay') },
    { id: 'key', label: t('syncStepKey') },
    { id: 'consent', label: t('syncStepConsent') },
    { id: 'done', label: t('syncStepDone') }
  ];
  const MIN_PASSPHRASE = 12;
  const SERVER_GUIDE = 'https://github.com/HalloWelt42/chrome-favoriten-manager/tree/main/server';
  const SYNC_PERIOD_MIN = 5;

  let step = $state<Step>('way');
  let mode = $state<'new' | 'join'>('new');
  let urlInput = $state(platform.syncServer ?? '');
  let deviceName = $state(defaultDeviceName());
  let probe = $state<{ state: 'idle' | 'checking' | 'ok' | 'bad' | 'https'; info?: ServerInfo; seconds?: number }>({ state: 'idle' });
  let busy = $state(false);
  let error = $state('');

  // Neu anlegen
  let pass1 = $state('');
  let pass2 = $state('');
  let showPass = $state(false);
  let vault = $state<NewVault | null>(null);
  let copied = $state(false);

  // Beitreten
  let code = $state('');
  let useRecovery = $state(false);
  let secret = $state('');
  let pending = $state<PendingJoin | null>(null);
  let root = $state<Uint8Array<ArrayBuffer> | null>(null);

  let consent = $state(false);
  let finished = $state<'running' | 'ok' | 'failed'>('running');

  const url = $derived(normalizeServerUrl(urlInput));
  const stepIndex = $derived(STEPS.findIndex((s) => s.id === step));
  const strength = $derived(Math.min(4, Math.floor(pass1.length / 6) + (/[^a-zA-Z]/.test(pass1) ? 1 : 0) - (pass1.length < MIN_PASSPHRASE ? 2 : 0)));
  const passError = $derived(
    pass1 && pass1.length < MIN_PASSPHRASE ? t('syncPassphraseTooShort') : pass2 && pass1 !== pass2 ? t('syncPassphraseMismatch') : ''
  );
  const lib = $derived(app.library);
  const counts = $derived(
    lib
      ? { favorites: lib.favorites.length, groups: lib.groups.length, images: libraryRefs(lib).length, trash: lib.trash.length }
      : { favorites: 0, groups: 0, images: 0, trash: 0 }
  );

  // Erreichbarkeit live prüfen, während die Adresse getippt wird.
  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const target = url;
    const raw = urlInput.trim();
    clearTimeout(probeTimer);
    if (!raw) {
      probe = { state: 'idle' };
      return;
    }
    if (!target) {
      probe = { state: 'https' };
      return;
    }
    probe = { state: 'checking' };
    probeTimer = setTimeout(async () => {
      const started = performance.now();
      try {
        const info = await sync.probe(target);
        if (url === target) probe = { state: 'ok', info, seconds: (performance.now() - started) / 1000 };
      } catch {
        if (url === target) probe = { state: 'bad' };
      }
    }, 450);
  });

  function fail(e: unknown): void {
    error = syncErrorText(errorCode(e));
  }

  async function close(): Promise<void> {
    if (pending && step !== 'done') await sync.abandon(pending);
    app.closeDialog();
  }

  async function nextFromWay(): Promise<void> {
    if (!url) return;
    error = '';
    // Zuerst und direkt im Klick: der Browser verlangt eine Nutzerhandlung für die Freigabe.
    const granted = await platform.syncAccess.request(url);
    if (!granted) {
      error = t('syncPermissionDenied');
      return;
    }
    busy = true;
    try {
      await sync.probe(url);
      step = 'key';
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  async function makeKey(): Promise<void> {
    busy = true;
    try {
      vault = await createVault(pass1);
    } finally {
      busy = false;
    }
  }

  async function nextFromJoin(): Promise<void> {
    if (!url) return;
    error = '';
    busy = true;
    try {
      pending ??= await sync.pair(url, code, deviceName.trim() || defaultDeviceName());
      root = await sync.unlock(pending, useRecovery ? { recovery: secret } : { passphrase: secret });
      step = 'consent';
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  async function start(): Promise<void> {
    if (!url || !consent) return;
    error = '';
    busy = true;
    try {
      if (mode === 'new' && vault) await sync.createVault(url, vault, deviceName.trim() || defaultDeviceName());
      else if (pending && root) await sync.join(pending, root);
      else return;
      step = 'done';
      finished = 'running';
      const result = await sync.run({ wait: true });
      finished = result === 'failed' ? 'failed' : 'ok';
      if (finished === 'failed') error = syncErrorText((await sync.status()).lastError?.code ?? 'unknown');
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  async function copyRecovery(): Promise<void> {
    if (!vault) return;
    await navigator.clipboard.writeText(vault.recoveryCode);
    copied = true;
  }

  function saveRecovery(): void {
    if (!vault) return;
    downloadText(`FavGrid\n${t('syncRecovery')}: ${vault.recoveryCode}\n${url ?? ''}\n`, 'favgrid-wiederherstellung.txt', 'text/plain');
  }

  function back(): void {
    error = '';
    step = STEPS[Math.max(0, stepIndex - 1)]!.id;
  }
</script>

<Dialog title={t('syncSetup')} icon="fa-solid fa-rotate" width="xl" onclose={close}>
  <div class="wizard">
    <ol class="steps">
      {#each STEPS as s, i (s.id)}
        <li class:active={s.id === step} class:done={i < stepIndex}>
          <span class="num">{#if i < stepIndex}<i class="fa-solid fa-check" aria-hidden="true"></i>{:else}{i + 1}{/if}</span>
          <span>{s.label}</span>
        </li>
      {/each}
    </ol>

    <section class="pane">
      {#if step === 'way'}
        <h3>{t('syncWayTitle')}</h3>
        <p class="lead">{t('syncWayText')}</p>
        <div class="cards">
          <button type="button" class="card" class:chosen={mode === 'new'} data-mode="new" onclick={() => (mode = 'new')}>
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            <span><b>{t('syncModeNew')}</b><small>{t('syncModeNewText')}</small></span>
          </button>
          <button type="button" class="card" class:chosen={mode === 'join'} data-mode="join" onclick={() => (mode = 'join')}>
            <i class="fa-solid fa-link" aria-hidden="true"></i>
            <span><b>{t('syncModeJoin')}</b><small>{t('syncModeJoinText')}</small></span>
          </button>
        </div>
        <label class="label" for="sync-url">{t('syncServerUrl')}</label>
        <div class="url">
          <i class="fa-solid fa-lock" aria-hidden="true"></i>
          <input id="sync-url" class="input" type="url" placeholder="https://" bind:value={urlInput} readonly={!!platform.syncServer} data-autofocus={!platform.syncServer || undefined} spellcheck="false" autocomplete="url" />
          <span class="probe {probe.state}">
            {#if probe.state === 'checking'}{t('syncServerChecking')}
            {:else if probe.state === 'ok'}<i class="fa-solid fa-circle" aria-hidden="true"></i>{t('syncServerOk', probe.info?.protokoll ?? 1, (probe.seconds ?? 0).toLocaleString(uiLanguage(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}
            {:else if probe.state === 'bad'}<i class="fa-solid fa-circle" aria-hidden="true"></i>{t('syncServerBad')}
            {:else if probe.state === 'https'}{t('syncServerNeedHttps')}{/if}
          </span>
        </div>
        <label class="label" for="sync-device">{t('syncDeviceName')}</label>
        <input id="sync-device" class="input" type="text" maxlength="80" bind:value={deviceName} />
        {#if !platform.syncServer}
          <a class="guide" href={SERVER_GUIDE} target="_blank" rel="noopener">
            <i class="fa-solid fa-server" aria-hidden="true"></i>
            <span><b>{t('syncNoServer')}</b> {t('syncWayServerText')}</span>
            <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
          </a>
        {/if}
      {:else if step === 'key' && mode === 'new'}
        <h3>{t('syncKeyTitle')}</h3>
        <p class="lead">{t('syncKeyText')}</p>
        <label class="label" for="sync-pass1">{t('syncPassphrase')}</label>
        <div class="url">
          <input id="sync-pass1" class="input" type={showPass ? 'text' : 'password'} autocomplete="new-password" bind:value={pass1} disabled={!!vault} data-autofocus />
          <button type="button" class="eye" title={t('syncPassphraseShow')} aria-label={t('syncPassphraseShow')} onclick={() => (showPass = !showPass)}>
            <i class={showPass ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'} aria-hidden="true"></i>
          </button>
        </div>
        <div class="meter" aria-hidden="true">
          {#each [0, 1, 2, 3] as i (i)}<span class:on={i < strength}></span>{/each}
        </div>
        <label class="label" for="sync-pass2">{t('syncPassphraseRepeat')}</label>
        <input id="sync-pass2" class="input" type={showPass ? 'text' : 'password'} autocomplete="new-password" bind:value={pass2} disabled={!!vault} />
        {#if passError}<p class="error">{passError}</p>{/if}
        {#if vault}
          <div class="box">
            <b><i class="fa-solid fa-life-ring" aria-hidden="true"></i> {t('syncRecovery')}</b>
            <code class="recovery" data-recovery>{vault.recoveryCode}</code>
            <p>{t('syncRecoveryText')}</p>
            <div class="row">
              <Button icon="fa-regular fa-copy" onclick={copyRecovery}>{copied ? t('syncCopied') : t('syncCopy')}</Button>
              <Button icon="fa-solid fa-download" onclick={saveRecovery}>{t('backupSave')}</Button>
            </div>
          </div>
        {/if}
      {:else if step === 'key'}
        <h3>{t('syncJoinTitle')}</h3>
        <p class="lead">{t('syncJoinText')}</p>
        <label class="label" for="sync-code">{t('syncPairCode')}</label>
        <input id="sync-code" class="input mono" type="text" maxlength="16" autocomplete="one-time-code" bind:value={code} disabled={!!pending} data-autofocus />
        <label class="label" for="sync-secret">{useRecovery ? t('syncRecovery') : t('syncPassphrase')}</label>
        <input id="sync-secret" class="input" class:mono={useRecovery} type={useRecovery ? 'text' : 'password'} autocomplete="current-password" bind:value={secret} />
        <button type="button" class="linkish" onclick={() => ((useRecovery = !useRecovery), (secret = ''))}>
          {useRecovery ? t('syncUsePassphrase') : t('syncUseRecovery')}
        </button>
        <p class="note"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> {t('syncJoinReplaces')}</p>
      {:else if step === 'consent'}
        <h3>{t('syncConsentTitle')}</h3>
        <p class="lead">{t('syncConsentText', url ? hostOf(url) : '')}</p>
        <div class="lists">
          <div class="box">
            <b><i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i> {t('syncTransferred')}</b>
            <dl>
              <dt><i class="fa-solid fa-star" aria-hidden="true"></i>{t('syncItemFavorites')}</dt><dd>{formatNumber(counts.favorites)}</dd>
              <dt><i class="fa-solid fa-layer-group" aria-hidden="true"></i>{t('syncItemGroups')}</dt><dd>{formatNumber(counts.groups)}</dd>
              <dt><i class="fa-regular fa-image" aria-hidden="true"></i>{t('syncItemImages')}</dt><dd>{formatNumber(counts.images)}</dd>
              <dt><i class="fa-solid fa-sliders" aria-hidden="true"></i>{t('syncItemSettings')}</dt><dd>{t('syncYes')}</dd>
              <dt><i class="fa-solid fa-trash" aria-hidden="true"></i>{t('syncItemTrash')}</dt><dd>{formatNumber(counts.trash)}</dd>
              <dt><i class="fa-solid fa-chart-simple" aria-hidden="true"></i>{t('syncItemVisits')}</dt><dd>{t('syncYes')}</dd>
            </dl>
          </div>
          <div class="box">
            <b><i class="fa-solid fa-ban" aria-hidden="true"></i> {t('syncNeverTransferred')}</b>
            <dl>
              <dt><i class="fa-solid fa-key" aria-hidden="true"></i>{t('syncItemKey')}</dt><dd>{t('syncStaysHere')}</dd>
              <dt><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>{t('syncItemHistory')}</dt><dd>{t('syncNever2')}</dd>
              <dt><i class="fa-solid fa-user" aria-hidden="true"></i>{t('syncItemAccount')}</dt><dd>{t('syncNoSuchThing')}</dd>
              <dt><i class="fa-solid fa-eye-slash" aria-hidden="true"></i>{t('syncItemTracking')}</dt><dd>{t('syncNever2')}</dd>
            </dl>
          </div>
        </div>
        <div class="box">
          <b><i class="fa-solid fa-lock" aria-hidden="true"></i> {t('syncE2eTitle')}</b>
          <p>{t('syncE2eText')}</p>
        </div>
        {#if mode === 'join'}<p class="note"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> {t('syncJoinReplaces')}</p>{/if}
        <label class="consent">
          <input type="checkbox" bind:checked={consent} data-consent />
          <span>{t('syncConsent')}</span>
        </label>
      {:else}
        <h3>{t('syncDoneTitle')}</h3>
        {#if finished === 'running'}
          <p class="lead"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> {t('syncDoneRunning')}</p>
        {:else if finished === 'ok'}
          <p class="lead ok" data-sync-done><i class="fa-solid fa-circle-check" aria-hidden="true"></i> {t('syncDoneOk', SYNC_PERIOD_MIN)}</p>
        {/if}
      {/if}

      {#if error}<p class="error" role="alert">{error}</p>{/if}

      <footer>
        {#if step === 'way'}
          <span class="hint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> {t('syncPermissionHint')}</span>
          <Button variant="ghost" onclick={close}>{t('cancel')}</Button>
          <Button variant="primary" icon="fa-solid fa-arrow-right" disabled={!url || probe.state === 'bad'} {busy} onclick={nextFromWay}>{t('syncNext')}</Button>
        {:else if step === 'key' && mode === 'new'}
          <span class="hint"><i class="fa-solid fa-microchip" aria-hidden="true"></i> {t('syncKdfHint')}</span>
          <Button variant="ghost" icon="fa-solid fa-arrow-left" onclick={back}>{t('syncBack')}</Button>
          {#if vault}
            <Button variant="primary" icon="fa-solid fa-arrow-right" onclick={() => (step = 'consent')}>{t('syncNext')}</Button>
          {:else}
            <Button variant="primary" icon="fa-solid fa-key" disabled={pass1.length < MIN_PASSPHRASE || pass1 !== pass2} {busy} onclick={makeKey}>{t('syncRecoveryCreate')}</Button>
          {/if}
        {:else if step === 'key'}
          <span class="hint"></span>
          <Button variant="ghost" icon="fa-solid fa-arrow-left" disabled={!!pending} onclick={back}>{t('syncBack')}</Button>
          <Button variant="primary" icon="fa-solid fa-arrow-right" disabled={!code.trim() || !secret} {busy} onclick={nextFromJoin}>{t('syncNext')}</Button>
        {:else if step === 'consent'}
          <a class="hint" href="https://github.com/HalloWelt42/chrome-favoriten-manager/blob/main/PRIVACY.md" target="_blank" rel="noopener">
            <i class="fa-solid fa-file-shield" aria-hidden="true"></i> {t('syncPrivacy')}
          </a>
          <Button variant="ghost" icon="fa-solid fa-arrow-left" onclick={back}>{t('syncBack')}</Button>
          <Button variant="primary" icon="fa-solid fa-rotate" disabled={!consent} {busy} onclick={start}>{t('syncStart')}</Button>
        {:else}
          <span class="hint"></span>
          <Button variant="primary" disabled={finished === 'running'} onclick={() => app.closeDialog()}>{t('close')}</Button>
        {/if}
      </footer>
    </section>
  </div>
</Dialog>

<style>
  .wizard {
    display: grid;
    grid-template-columns: minmax(10em, 14em) minmax(0, 1fr);
    gap: 20px;
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--radius-s);
    color: var(--text-muted);
  }

  .steps li.active {
    background: var(--surface-select);
    color: var(--text);
    font-weight: 600;
  }

  .num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.8em;
    height: 1.8em;
    border-radius: 50%;
    background: var(--surface-raised);
    font-size: var(--fs-small);
  }

  .active .num {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .done .num {
    background: var(--success);
    color: #fff;
  }

  .pane {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: var(--fs-large);
  }

  .lead {
    margin: 0 0 8px;
    color: var(--text-muted);
  }

  .lead.ok i {
    color: var(--success);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
    gap: 10px;
    margin-bottom: 6px;
  }

  .card {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
    color: var(--text);
    text-align: left;
  }

  .card.chosen {
    background: var(--surface-select);
  }

  .card > i {
    margin-top: 3px;
    color: var(--accent);
  }

  .card span {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .card small {
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .label {
    margin-top: 6px;
    font-weight: 600;
    font-size: var(--fs-small);
  }

  .url {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .url .input {
    flex: 1;
    min-width: 0;
  }

  .url > i {
    color: var(--text-faint);
  }

  .probe {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--text-muted);
    font-size: var(--fs-small);
    white-space: nowrap;
  }

  .probe i {
    font-size: 0.6em;
  }

  .probe.ok i {
    color: var(--success);
  }

  .probe.bad i,
  .probe.https {
    color: var(--danger);
  }

  .eye {
    width: 40px;
    height: 40px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
    color: var(--text-muted);
  }

  .meter {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
  }

  .meter span {
    height: 4px;
    border-radius: 2px;
    background: var(--line);
  }

  .meter span.on {
    background: var(--success);
  }

  .mono,
  .recovery {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.04em;
  }

  .box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
  }

  .box p {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .recovery {
    font-size: 1.1em;
    overflow-wrap: anywhere;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .lists {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16em, 1fr));
    gap: 10px;
  }

  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px 12px;
    margin: 4px 0 0;
    font-size: var(--fs-small);
  }

  dt {
    display: flex;
    gap: 8px;
    align-items: center;
    color: var(--text-muted);
  }

  dt i {
    width: 1.2em;
    text-align: center;
  }

  dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .consent {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-top: 6px;
  }

  .consent input {
    margin-top: 3px;
  }

  .note {
    margin: 4px 0 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .guide {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 8px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-raised);
    color: var(--text-muted);
    font-size: var(--fs-small);
    text-decoration: none;
  }

  .guide b {
    color: var(--text);
  }

  .linkish {
    align-self: flex-start;
    padding: 0;
    border: none;
    background: none;
    color: var(--accent);
    font-size: var(--fs-small);
  }

  .error {
    margin: 4px 0 0;
    color: var(--danger);
    font-size: var(--fs-small);
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }

  footer .hint {
    flex: 1 1 12em;
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
    text-decoration: none;
  }

  @media (max-width: 760px) {
    .wizard {
      grid-template-columns: 1fr;
    }

    .steps {
      flex-direction: row;
      flex-wrap: wrap;
    }

    /* Schmal: die Erreichbarkeit unter die Adresse, damit die Adresse ganz lesbar bleibt. */
    .url:has(> .probe) {
      flex-wrap: wrap;
    }

    .url:has(> .probe) .input {
      flex-basis: calc(100% - 44px);
    }

    .url > .probe {
      flex-basis: 100%;
      padding-left: 28px;
      white-space: normal;
    }
  }
</style>

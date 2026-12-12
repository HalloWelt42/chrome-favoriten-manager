<script lang="ts">
  /**
   * Beitritt der Webseite: Code von einem Gerät, das schon abgleicht, dazu Passphrase oder
   * Wiederherstellungsschlüssel. Die Seite spricht nur mit dem Server, der sie ausliefert.
   * Erst nach dem ersten vollständigen Abgleich meldet sie sich als verbunden (onjoined).
   */
  import { sync } from '../app/services';
  import { t } from '../i18n';
  import { errorCode, type PendingJoin } from '../sync/service';
  import Button from '../ui/Button.svelte';
  import { defaultDeviceName, syncErrorText } from '../newtab/syncState.svelte';

  interface Props {
    onjoining: (active: boolean) => void;
  }

  let { onjoining }: Props = $props();

  const url = location.origin;
  let code = $state('');
  let secret = $state('');
  let useRecovery = $state(false);
  let showSecret = $state(false);
  let deviceName = $state(defaultDeviceName());
  let busy = $state(false);
  let phase = $state<'form' | 'syncing'>('form');
  let error = $state('');
  let pending = $state<PendingJoin | null>(null);

  const ready = $derived(code.replace(/[\s-]/g, '').length >= 8 && secret.trim().length > 0);

  async function join(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!ready || busy) return;
    error = '';
    busy = true;
    onjoining(true);
    try {
      pending ??= await sync.pair(url, code.trim(), deviceName.trim() || defaultDeviceName());
      const root = await sync.unlock(pending, useRecovery ? { recovery: secret } : { passphrase: secret.trim() });
      phase = 'syncing';
      await sync.join(pending, root);
      pending = null;
      const result = await sync.run({ wait: true });
      if (result === 'failed') error = syncErrorText((await sync.status()).lastError?.code ?? 'unknown');
      onjoining(false);
    } catch (e) {
      error = syncErrorText(errorCode(e));
      phase = 'form';
      onjoining(false);
    } finally {
      busy = false;
    }
  }
</script>

<main class="join">
  <div class="card">
    <div class="brand">
      <img src="/assets/icons/icon-128.png" alt="" width="48" height="48" />
      <div>
        <h1>FavGrid</h1>
        <p class="host">{location.host}</p>
      </div>
    </div>

    {#if phase === 'syncing'}
      <p class="syncing"><i class="fa-solid fa-rotate fa-spin" aria-hidden="true"></i> {t('syncDoneRunning')}</p>
    {:else}
      <h2>{t('webJoinTitle')}</h2>
      <p class="lead">{t('webJoinText')}</p>
      <form onsubmit={join}>
        <label for="join-code">{t('syncPairCode')}</label>
        <input
          id="join-code"
          class="input mono"
          type="text"
          maxlength="16"
          autocomplete="one-time-code"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="next"
          bind:value={code}
          disabled={!!pending}
        />

        <label for="join-secret">{useRecovery ? t('syncRecovery') : t('syncPassphrase')}</label>
        <div class="secret">
          <input
            id="join-secret"
            class="input"
            class:mono={useRecovery}
            type={useRecovery || showSecret ? 'text' : 'password'}
            autocomplete={useRecovery ? 'off' : 'current-password'}
            autocapitalize={useRecovery ? 'characters' : 'off'}
            autocorrect="off"
            spellcheck="false"
            enterkeyhint="go"
            bind:value={secret}
          />
          {#if !useRecovery}
            <button type="button" class="eye" title={t('syncPassphraseShow')} aria-label={t('syncPassphraseShow')} onclick={() => (showSecret = !showSecret)}>
              <i class={showSecret ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'} aria-hidden="true"></i>
            </button>
          {/if}
        </div>
        <button type="button" class="link" onclick={() => ((useRecovery = !useRecovery), (secret = ''))}>
          {useRecovery ? t('syncUsePassphrase') : t('syncUseRecovery')}
        </button>

        <label for="join-device">{t('syncDeviceName')}</label>
        <input id="join-device" class="input" type="text" maxlength="80" enterkeyhint="go" bind:value={deviceName} />

        <p class="note"><i class="fa-solid fa-lock" aria-hidden="true"></i> {t('webJoinPrivacy')}</p>

        {#if error}<p class="error" role="alert"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> {error}</p>{/if}

        <Button variant="primary" icon="fa-solid fa-link" type="submit" disabled={!ready} {busy}>{busy ? t('syncWorking') : t('webJoin')}</Button>
      </form>
    {/if}
  </div>
</main>

<style>
  .join {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
    background: var(--bg-page);
  }

  .card {
    width: min(440px, 100%);
    padding: 24px;
    border-radius: var(--radius-l);
    background: var(--surface-solid);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
  }

  h1 {
    margin: 0;
    font-size: var(--fs-title);
  }

  .host {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  h2 {
    margin: 0 0 6px;
    font-size: var(--fs-large);
  }

  .lead {
    margin: 0 0 16px;
    color: var(--text-muted);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    margin-top: 8px;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  /* 16px und mehr: iOS vergrößert die Seite sonst beim Tippen ins Feld. */
  .input {
    width: 100%;
    min-height: 44px;
    font-size: max(16px, var(--fs-base));
  }

  .mono {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    letter-spacing: 0.08em;
  }

  .secret {
    position: relative;
  }

  .secret .input {
    padding-right: 48px;
  }

  .eye {
    position: absolute;
    top: 0;
    right: 0;
    width: 44px;
    height: 44px;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }

  .link {
    align-self: flex-start;
    min-height: 36px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: var(--fs-small);
    cursor: pointer;
  }

  .note {
    margin: 12px 0 4px;
    color: var(--text-muted);
    font-size: var(--fs-small);
  }

  .error {
    margin: 4px 0;
    color: var(--danger);
  }

  .syncing {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 12px 0;
    font-size: var(--fs-large);
  }

  form :global(button[type='submit']) {
    margin-top: 12px;
    min-height: 48px;
  }
</style>

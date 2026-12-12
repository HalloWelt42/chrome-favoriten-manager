/** Sync-Zustand für die Oberfläche: Verbindung und letzter Abgleich, live aus dem Speicher. */
import { sync } from '../app/services';
import { platform } from '../platform';
import { t, type MessageKey } from '../i18n';
import { reviewSize, type SyncReview } from '../sync/review';
import { assetUrls } from '../ui/assetUrls.svelte';
import { IDLE_STATUS, SYNC_CONNECTION_KEY, SYNC_REVIEW_KEY, SYNC_STATUS_KEY, type SyncConnection, type SyncErrorCode, type SyncStatus } from '../sync/service';

/** waiting: ein großer Schub wartet auf Zustimmung. */
export type SyncLamp = 'off' | 'ok' | 'running' | 'error' | 'waiting';

export function relativeTime(ts: number, now = Date.now()): string {
  if (!ts) return t('syncNever');
  const minutes = Math.floor((now - ts) / 60_000);
  if (minutes < 1) return t('syncJustNow');
  if (minutes < 60) return t('syncMinutesAgo', minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('syncHoursAgo', hours);
  return t('syncDaysAgo', Math.floor(hours / 24));
}

export function syncErrorText(code: SyncErrorCode): string {
  return t(`syncErr_${code.replace(/-/g, '_')}` as MessageKey);
}

/** Nur der Rechnername einer Adresse, für Anzeigen. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

class SyncView {
  connection = $state<SyncConnection | null>(null);
  /** Verbindung einmal gelesen (die Webseite entscheidet danach zwischen Beitritt und Oberfläche). */
  loaded = $state(false);
  status = $state<SyncStatus>(IDLE_STATUS);
  /** Zurückgehaltener Schub, der auf Zustimmung wartet. */
  review = $state<SyncReview | null>(null);
  readonly waiting: number = $derived(this.review ? reviewSize(this.review) : 0);
  /** Tickt jede Minute, damit "vor 2 Min" weiterläuft. */
  now = $state(Date.now());
  private started = false;

  readonly lamp: SyncLamp = $derived(
    !this.connection ? 'off' : this.status.running ? 'running' : this.status.lastError ? 'error' : this.review ? 'waiting' : 'ok'
  );

  readonly label: string = $derived(
    this.lamp === 'off'
      ? t('syncOff')
      : this.lamp === 'running'
        ? t('syncRunning')
        : this.lamp === 'error'
          ? t('syncFailedShort')
          : this.lamp === 'waiting'
            ? t('syncWaiting', this.waiting)
            : t('syncAgo', relativeTime(this.status.lastSuccess, this.now))
  );

  /** Kurzform für enge Köpfe (Telefon): nur die Zeit seit dem letzten Abgleich. */
  readonly shortLabel: string = $derived(
    this.lamp === 'ok' ? relativeTime(this.status.lastSuccess, this.now) : this.lamp === 'waiting' ? t('syncWaitingShort', this.waiting) : this.label
  );

  start(): void {
    if (this.started) return;
    this.started = true;
    void sync.connection().then((c) => {
      this.connection = c;
      this.loaded = true;
    });
    void sync.status().then((s) => (this.status = s));
    void sync.review().then((r) => (this.review = r));
    platform.kv.onChanged((changes) => {
      if (SYNC_REVIEW_KEY in changes) void sync.review().then((r) => (this.review = r));
      if (SYNC_CONNECTION_KEY in changes) void sync.connection().then((c) => (this.connection = c));
      if (SYNC_STATUS_KEY in changes) {
        void sync.status().then((s) => {
          // Neu geholte Bilder (Hintergrund, Symbole) gleich zeigen, nicht erst nach einem Neustart.
          if (s.lastResult?.imagesIn && s.lastSuccess !== this.status.lastSuccess) assetUrls.retryMissing();
          this.status = s;
        });
      }
    });
    setInterval(() => (this.now = Date.now()), 30_000);
  }

  runNow(): Promise<unknown> {
    return sync.run({ wait: true });
  }

  /** Antwort auf die Rückfrage; danach gleicht das Gerät gleich ab. */
  settle(decision: 'accept' | 'discard'): Promise<'done' | 'busy' | 'off' | 'failed'> {
    this.review = null;
    return sync.settleReview(decision);
  }
}

export const syncView = new SyncView();

/** Vorschlag für den Gerätenamen aus System und Browser (nur zur Anzeige in der Geräteliste). */
export function defaultDeviceName(): string {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : '?';
  const browser = 'brave' in navigator ? 'Brave' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : 'Safari';
  return `${os} · ${browser}`;
}

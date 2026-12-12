/**
 * Verwaltung einer bestehenden Sync-Verbindung: Geräte, Belegung, Kopplungscode, Passphrase, Trennen, Löschen.
 * Eine Wahrheit für die Einstellungen im Browser (SyncSection) und die Sync-Seite am Telefon (SyncPage); beide
 * zeichnen nur. Löschen und Trennen fragen vorher und nennen die Folgen.
 */
import { sync } from '../app/services';
import { t } from '../i18n';
import { platform } from '../platform';
import { errorCode, type SyncConnection } from '../sync/service';
import type { Pairing, ServerDevice, ServerUsage } from '../sync/transport';
import { toasts } from '../ui/toasts.svelte';
import { app } from './state.svelte';
import { hostOf, syncErrorText, syncView } from './syncState.svelte';

export const MIN_PASSPHRASE = 12;

export class SyncPanel {
  devices = $state<ServerDevice[]>([]);
  usage = $state<ServerUsage | null>(null);
  /** Größtes Bild, das der Server annimmt (aus /v1/info), nur wenn Bilder zu groß waren. */
  imageLimit = $state<number | null>(null);
  pairing = $state<Pairing | null>(null);
  renaming = $state<{ id: string; name: string } | null>(null);
  newPass = $state<string | null>(null);
  busy = $state(false);
  private loadedFor = '';

  /** Im Aufbau einer Komponente aufrufen: lädt Geräte und Belegung nach jedem Abgleich neu. */
  track(): void {
    $effect(() => {
      const c = syncView.connection;
      const success = syncView.status.lastSuccess;
      if (!c) return;
      const key = `${c.vault}:${success}`;
      if (key === this.loadedFor) return;
      this.loadedFor = key;
      void this.refresh(c);
    });
  }

  private async refresh(c: SyncConnection): Promise<void> {
    try {
      [this.devices, this.usage] = await Promise.all([sync.devices(), sync.usage()]);
      if (syncView.status.lastResult?.imagesTooLarge) this.imageLimit = (await sync.probe(c.url)).grenzen.bild_bytes;
    } catch {
      // Ohne Server bleibt die letzte Liste stehen; der Fehler steht schon im Zustand.
    }
  }

  async act(fn: () => Promise<unknown>, done?: string): Promise<void> {
    this.busy = true;
    try {
      await fn();
      if (done) toasts.show(done);
    } catch (e) {
      toasts.error(syncErrorText(errorCode(e)));
    } finally {
      this.busy = false;
    }
  }

  async allowAgain(): Promise<void> {
    const c = syncView.connection;
    if (c && (await platform.syncAccess.request(c.url))) void syncView.runNow();
  }

  addDevice(): Promise<void> {
    return this.act(async () => (this.pairing = await sync.pairingCode()));
  }

  confirmRemove(device: ServerDevice): void {
    app.confirm({
      title: t('syncDeviceRemoveTitle', device.name),
      message: t('syncDeviceRemoveText'),
      confirmLabel: t('syncDeviceRemove'),
      danger: true,
      onConfirm: () =>
        this.act(async () => {
          await sync.removeDevice(device.id);
          this.devices = this.devices.filter((d) => d.id !== device.id);
        })
    });
  }

  confirmDisconnect(): void {
    app.confirm({
      title: t('syncDisconnectTitle'),
      message: t('syncDisconnectText'),
      confirmLabel: t('syncDisconnect'),
      danger: false,
      onConfirm: () => this.act(() => sync.disconnect())
    });
  }

  confirmDeleteRemote(): void {
    const c = syncView.connection;
    if (!c) return;
    app.confirm({
      title: t('syncDeleteRemoteTitle'),
      message: t('syncDeleteRemoteText', hostOf(c.url)),
      confirmLabel: t('syncDeleteRemoteConfirm'),
      danger: true,
      onConfirm: () => this.act(() => sync.deleteRemote())
    });
  }

  async saveRename(): Promise<void> {
    const r = this.renaming;
    if (!r || !r.name.trim()) return;
    const name = r.name.trim();
    await this.act(async () => {
      await sync.renameDevice(r.id, name);
      this.devices = this.devices.map((d) => (d.id === r.id ? { ...d, name } : d));
      this.renaming = null;
    });
  }

  async savePassphrase(): Promise<void> {
    const value = this.newPass;
    if (!value || value.length < MIN_PASSPHRASE) return;
    await this.act(async () => {
      await sync.changePassphrase(value);
      this.newPass = null;
    }, t('syncChangeKeyDone'));
  }
}

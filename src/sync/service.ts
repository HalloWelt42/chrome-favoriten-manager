/**
 * Sync eines Geräts: Verbindung einrichten, Abgleich ausführen, Zustand melden.
 *
 * Verbindung (mit Datenschlüssel), Fortschritt und Zustand liegen nur im Gerät, in eigenen
 * Schlüsseln neben der Bibliothek; sie gehen nie in Sicherungen oder den Sync selbst. Ein
 * Abgleich läuft browserweit höchstens einmal gleichzeitig (Web Locks).
 */
import type { AssetStore } from '../data/assets';
import type { KeyValueStore } from '../data/keyValue';
import { initialProgress, syncRound, type SyncLibraryAccess, type SyncProgress } from './engine';
import { FavGridServer, ServerError, type Pairing, type ServerAccess, type ServerDevice, type ServerInfo, type ServerUsage } from './transport';
import {
  decodeHeader,
  deriveKeys,
  encodeHeader,
  fromBase64,
  rewrapPassphrase,
  toBase64,
  unlockVault,
  VaultError,
  type NewVault,
  type VaultKeys
} from './vault';

export const SYNC_CONNECTION_KEY = 'syncConnection';
export const SYNC_PROGRESS_KEY = 'syncProgress';
export const SYNC_STATUS_KEY = 'syncStatus';
const SYNC_LOCK = 'favgrid-sync';

export interface SyncConnection {
  kind: 'server';
  url: string;
  vault: string;
  device: string;
  token: string;
  deviceName: string;
  /** Datenschlüssel (base64); verlässt das Gerät nie. */
  root: string;
  since: number;
}

export type SyncErrorCode =
  | 'offline'
  | 'unauthorized'
  | 'full'
  | 'too-many'
  | 'too-large'
  | 'protocol'
  | 'server'
  | 'not-found'
  | 'permission'
  | 'wrong-secret'
  | 'bad-data'
  | 'bad-header'
  | 'unknown';

export interface SyncStatus {
  running: boolean;
  lastSuccess: number;
  lastError: { code: SyncErrorCode; detail: string; at: number } | null;
  lastResult: { received: number; sent: number; imagesIn: number; imagesOut: number } | null;
}

export const IDLE_STATUS: SyncStatus = { running: false, lastSuccess: 0, lastError: null, lastResult: null };

export interface SyncServiceOptions {
  kv: KeyValueStore;
  library: SyncLibraryAccess;
  assets: AssetStore;
  /** Darf dieses Gerät die Adresse erreichen (Erweiterung: Host-Berechtigung)? */
  hasAccess(url: string): Promise<boolean>;
  now?: () => number;
}

export function errorCode(error: unknown): SyncErrorCode {
  if (error instanceof ServerError) return error.code;
  if (error instanceof VaultError) return error.code;
  return 'unknown';
}

/** Schritt zwischen Koppeln und Passphrase: das Gerät ist beim Server, der Tresor noch zu. */
export interface PendingJoin {
  url: string;
  access: ServerAccess;
  deviceName: string;
}

export class SyncService {
  private readonly now: () => number;

  constructor(private readonly options: SyncServiceOptions) {
    this.now = options.now ?? Date.now;
  }

  // -- Zustand -----------------------------------------------------------------------------

  async connection(): Promise<SyncConnection | null> {
    const stored = await this.options.kv.get([SYNC_CONNECTION_KEY]);
    const c = stored[SYNC_CONNECTION_KEY] as SyncConnection | undefined;
    return c && c.kind === 'server' && c.token && c.root ? c : null;
  }

  async status(): Promise<SyncStatus> {
    const stored = await this.options.kv.get([SYNC_STATUS_KEY]);
    return { ...IDLE_STATUS, ...(stored[SYNC_STATUS_KEY] as Partial<SyncStatus> | undefined) };
  }

  private async setStatus(patch: Partial<SyncStatus>): Promise<void> {
    await this.options.kv.set({ [SYNC_STATUS_KEY]: { ...(await this.status()), ...patch } });
  }

  private async progress(): Promise<SyncProgress> {
    const stored = await this.options.kv.get([SYNC_PROGRESS_KEY]);
    return (stored[SYNC_PROGRESS_KEY] as SyncProgress | undefined) ?? initialProgress(false);
  }

  server(connection: SyncConnection): FavGridServer {
    return new FavGridServer(connection.url, { vault: connection.vault, token: connection.token });
  }

  private async keys(connection: SyncConnection): Promise<VaultKeys> {
    return deriveKeys(fromBase64(connection.root));
  }

  // -- Abgleich ----------------------------------------------------------------------------

  /**
   * Ein Abgleich. Läuft schon einer, kommt 'busy' zurück; mit wait wartet er auf ihn und
   * gleicht danach selbst ab (für Bedienung, die ein Ergebnis zeigen will). Fehler landen im Zustand.
   */
  async run(options: { wait?: boolean } = {}): Promise<'done' | 'busy' | 'off' | 'failed'> {
    const connection = await this.connection();
    if (!connection) return 'off';
    const go = async (): Promise<'done' | 'failed'> => {
      await this.setStatus({ running: true });
      try {
        if (!(await this.options.hasAccess(connection.url))) throw Object.assign(new Error('permission'), { syncCode: 'permission' as const });
        const result = await syncRound(
          {
            library: this.options.library,
            assets: this.options.assets,
            transport: this.server(connection).transport(connection.device),
            keys: await this.keys(connection),
            saveProgress: (progress) => this.options.kv.set({ [SYNC_PROGRESS_KEY]: progress })
          },
          await this.progress()
        );
        const { received, sent, imagesIn, imagesOut } = result;
        await this.setStatus({ running: false, lastSuccess: this.now(), lastError: null, lastResult: { received, sent, imagesIn, imagesOut } });
        return 'done';
      } catch (error) {
        // Auch null und andere Nicht-Fehler kommen hier an (etwa abgebrochene Anfragen der Datenbank).
        const code = (error as { syncCode?: SyncErrorCode } | null)?.syncCode ?? errorCode(error);
        console.warn('[FavGrid] Sync', error, error instanceof Error ? error.stack : '');
        await this.setStatus({ running: false, lastError: { code, detail: error instanceof Error ? error.message : String(error), at: this.now() } });
        return 'failed';
      }
    };
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request(SYNC_LOCK, { ifAvailable: !options.wait }, (lock) => (lock ? go() : 'busy'));
    }
    return go();
  }

  // -- Einrichten --------------------------------------------------------------------------

  async probe(url: string): Promise<ServerInfo> {
    return new FavGridServer(url).info();
  }

  private async connect(url: string, access: ServerAccess, deviceName: string, root: Uint8Array<ArrayBuffer>, adopt: boolean): Promise<void> {
    const connection: SyncConnection = {
      kind: 'server',
      url,
      vault: access.tresor,
      device: access.geraet,
      token: access.token,
      deviceName,
      root: toBase64(root),
      since: this.now()
    };
    await this.options.kv.set({
      [SYNC_CONNECTION_KEY]: connection,
      [SYNC_PROGRESS_KEY]: initialProgress(adopt),
      [SYNC_STATUS_KEY]: IDLE_STATUS
    });
  }

  /** Neuer Tresor beim Server; der Schlüssel entsteht vorher im Gerät (createVault). */
  async createVault(url: string, vault: NewVault, deviceName: string): Promise<void> {
    const access = await new FavGridServer(url).createVault(encodeHeader(vault.header), deviceName);
    await this.connect(url, access, deviceName, vault.root, false);
  }

  /** Erster Schritt beim Beitreten: mit dem Code eines anderen Geräts koppeln. */
  async pair(url: string, code: string, deviceName: string): Promise<PendingJoin> {
    return { url, access: await new FavGridServer(url).pair(code, deviceName), deviceName };
  }

  /** Zweiter Schritt: Tresor öffnen; liefert den Datenschlüssel (Fehler bei falschem Geheimnis). */
  async unlock(pending: PendingJoin, secret: { passphrase: string } | { recovery: string }): Promise<Uint8Array<ArrayBuffer>> {
    return unlockVault(decodeHeader(pending.access.kopf), secret);
  }

  /** Dritter Schritt nach der Zustimmung: verbinden; der Stand des Tresors wird übernommen. */
  async join(pending: PendingJoin, root: Uint8Array<ArrayBuffer>): Promise<void> {
    await this.connect(pending.url, pending.access, pending.deviceName, root, true);
  }

  /** Beitritt abgebrochen: das schon gekoppelte Gerät wieder abmelden. */
  async abandon(pending: PendingJoin): Promise<void> {
    const server = new FavGridServer(pending.url, { vault: pending.access.tresor, token: pending.access.token });
    await server.removeDevice(pending.access.geraet).catch(() => undefined);
  }

  // -- Verwalten ---------------------------------------------------------------------------

  async devices(): Promise<ServerDevice[]> {
    const c = await this.connection();
    return c ? this.server(c).devices() : [];
  }

  async usage(): Promise<ServerUsage | null> {
    const c = await this.connection();
    return c ? this.server(c).usage() : null;
  }

  async pairingCode(): Promise<Pairing> {
    const c = await this.connection();
    if (!c) throw new ServerError('unauthorized');
    return this.server(c).createPairing();
  }

  async renameDevice(id: string, name: string): Promise<void> {
    const c = await this.connection();
    if (!c) return;
    await this.server(c).renameDevice(id, name);
    if (id === c.device) await this.options.kv.set({ [SYNC_CONNECTION_KEY]: { ...c, deviceName: name } });
  }

  async removeDevice(id: string): Promise<void> {
    const c = await this.connection();
    if (c) await this.server(c).removeDevice(id);
  }

  async changePassphrase(passphrase: string): Promise<void> {
    const c = await this.connection();
    if (!c) return;
    const server = this.server(c);
    await server.setHeader(encodeHeader(await rewrapPassphrase(decodeHeader(await server.header()), fromBase64(c.root), passphrase)));
  }

  /** Nur dieses Gerät trennen; die Favoriten bleiben hier, der Tresor auf dem Server. */
  async disconnect(): Promise<void> {
    const c = await this.connection();
    if (c) await this.server(c).removeDevice(c.device).catch(() => undefined);
    await this.forget();
  }

  /** Tresor auf dem Server löschen (alle Geräte verlieren den Sync, ihre Favoriten bleiben). */
  async deleteRemote(): Promise<void> {
    const c = await this.connection();
    if (c) await this.server(c).deleteVault();
    await this.forget();
  }

  private async forget(): Promise<void> {
    await this.options.kv.set({ [SYNC_CONNECTION_KEY]: null, [SYNC_PROGRESS_KEY]: null, [SYNC_STATUS_KEY]: IDLE_STATUS });
  }
}

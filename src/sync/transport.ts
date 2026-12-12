/**
 * Transport: legt verschlüsselte Blöcke und Bilder ab und holt sie wieder. Er sieht nur
 * undurchsichtige Bytes. Der Sync (engine.ts) kennt nur diese Schnittstelle; heute gibt es
 * den FavGrid-Server (Protokoll v1), weitere Wege kommen als eigene Umsetzung dazu.
 */

export interface RemoteBlock {
  cursor: number;
  /** Gerät, das den Block abgelegt hat (Kennung beim Transport). */
  device: string;
  time: number;
  data: Uint8Array<ArrayBuffer>;
}

export interface PullResult {
  blocks: RemoteBlock[];
  cursor: number;
  more: boolean;
}

export interface SyncTransport {
  /** Eigene Kennung beim Transport; eigene Blöcke überspringt der Sync. */
  readonly device: string;
  pull(cursor: number): Promise<PullResult>;
  push(data: Uint8Array<ArrayBuffer>): Promise<number>;
  missingImages(ids: string[]): Promise<string[]>;
  putImage(id: string, data: Uint8Array<ArrayBuffer>): Promise<void>;
  getImage(id: string): Promise<Uint8Array<ArrayBuffer> | null>;
}

// -- FavGrid-Server ------------------------------------------------------------------------

export type ServerErrorCode = 'offline' | 'unauthorized' | 'not-found' | 'full' | 'too-many' | 'too-large' | 'protocol' | 'server';

export class ServerError extends Error {
  constructor(
    readonly code: ServerErrorCode,
    readonly detail = ''
  ) {
    super(detail || code);
  }
}

export interface ServerLimits {
  tresor_bytes: number;
  block_bytes: number;
  bild_bytes: number;
  anfragen_je_minute: number;
  kopplung_minuten: number;
}

export interface ServerInfo {
  name: string;
  protokoll: number;
  grenzen: ServerLimits;
}

export interface ServerAccess {
  tresor: string;
  geraet: string;
  token: string;
  kopf: string;
}

export interface ServerDevice {
  id: string;
  name: string;
  angelegt: number;
  zuletzt: number;
  dieses: boolean;
}

export interface ServerUsage {
  bytes: number;
  grenze: number;
  bloecke: number;
  bilder: number;
  geraete: number;
}

export interface Pairing {
  code: string;
  gueltig_bis: number;
}

interface WireBlock {
  marke: number;
  geraet: string;
  zeit: number;
  inhalt: string;
}

export const PROTOCOL = 1;
const TIMEOUT_MS = 30_000;

/** Bereinigte Adresse eines Servers (nur https, ohne Pfad am Ende). */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    // Nur https; ohne Verschlüsselung auf dem Weg nur der eigene Rechner (Entwicklung, Proxy davor).
    const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) || url.username || url.password) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function statusError(status: number, detail: string): ServerError {
  if (status === 401 || status === 403) return new ServerError('unauthorized', detail);
  if (status === 404) return new ServerError('not-found', detail);
  if (status === 413) return new ServerError('too-large', detail);
  if (status === 429) return new ServerError('too-many', detail);
  if (status === 507) return new ServerError('full', detail);
  return new ServerError('server', detail);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Ruft den Server auf; ohne Gerätezugang nur die offenen Aufrufe (Info, Anlegen, Koppeln). */
export class FavGridServer {
  constructor(
    readonly baseUrl: string,
    private readonly access: { vault: string; token: string } | null = null,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args)
  ) {}

  private async call(method: string, path: string, body?: unknown, raw?: Uint8Array<ArrayBuffer>): Promise<Response> {
    const headers: Record<string, string> = {};
    if (this.access) headers.Authorization = `Bearer ${this.access.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (raw) headers['Content-Type'] = 'application/octet-stream';
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: 'no-store',
        credentials: 'omit'
      });
    } catch (error) {
      throw new ServerError('offline', error instanceof Error ? error.message : String(error));
    }
    if (!response.ok) {
      const detail = await response.json().then((j: { detail?: unknown }) => (typeof j.detail === 'string' ? j.detail : ''), () => '');
      throw statusError(response.status, detail);
    }
    return response;
  }

  private vaultPath(rest = ''): string {
    if (!this.access) throw new ServerError('unauthorized');
    return `/v1/tresore/${encodeURIComponent(this.access.vault)}${rest}`;
  }

  async info(): Promise<ServerInfo> {
    const info = (await (await this.call('GET', '/v1/info')).json()) as ServerInfo;
    if (info.protokoll !== PROTOCOL) throw new ServerError('protocol', String(info.protokoll));
    return info;
  }

  async createVault(header: string, deviceName: string): Promise<ServerAccess> {
    return (await this.call('POST', '/v1/tresore', { kopf: header, geraet: { name: deviceName } })).json() as Promise<ServerAccess>;
  }

  async pair(code: string, deviceName: string): Promise<ServerAccess> {
    return (await this.call('POST', '/v1/geraete', { code, geraet: { name: deviceName } })).json() as Promise<ServerAccess>;
  }

  async header(): Promise<string> {
    return ((await (await this.call('GET', this.vaultPath('/kopf'))).json()) as { kopf: string }).kopf;
  }

  async setHeader(header: string): Promise<void> {
    await this.call('PUT', this.vaultPath('/kopf'), { kopf: header });
  }

  async createPairing(): Promise<Pairing> {
    return (await this.call('POST', this.vaultPath('/kopplungen'))).json() as Promise<Pairing>;
  }

  async devices(): Promise<ServerDevice[]> {
    return ((await (await this.call('GET', this.vaultPath('/geraete'))).json()) as { geraete: ServerDevice[] }).geraete;
  }

  async renameDevice(id: string, name: string): Promise<void> {
    await this.call('PATCH', this.vaultPath(`/geraete/${encodeURIComponent(id)}`), { name });
  }

  async removeDevice(id: string): Promise<void> {
    await this.call('DELETE', this.vaultPath(`/geraete/${encodeURIComponent(id)}`));
  }

  async usage(): Promise<ServerUsage> {
    return (await this.call('GET', this.vaultPath('/stand'))).json() as Promise<ServerUsage>;
  }

  async deleteVault(): Promise<void> {
    await this.call('DELETE', this.vaultPath());
  }

  /** Transport für den Sync mit diesem Zugang. */
  transport(device: string): SyncTransport {
    return {
      device,
      pull: async (cursor) => {
        const r = (await (await this.call('GET', this.vaultPath(`/aenderungen?seit=${cursor}`))).json()) as {
          bloecke: WireBlock[];
          marke: number;
          mehr: boolean;
        };
        return {
          blocks: r.bloecke.map((b) => ({ cursor: b.marke, device: b.geraet, time: b.zeit, data: fromBase64(b.inhalt) })),
          cursor: r.marke,
          more: r.mehr
        };
      },
      push: async (data) => ((await (await this.call('POST', this.vaultPath('/aenderungen'), undefined, data)).json()) as { marke: number }).marke,
      missingImages: async (ids) => ((await (await this.call('POST', this.vaultPath('/bilder/fehlen'), { kennungen: ids })).json()) as { fehlen: string[] }).fehlen,
      putImage: async (id, data) => {
        await this.call('PUT', this.vaultPath(`/bilder/${id}`), undefined, data);
      },
      getImage: async (id) => {
        try {
          return new Uint8Array(await (await this.call('GET', this.vaultPath(`/bilder/${id}`))).arrayBuffer());
        } catch (error) {
          if (error instanceof ServerError && error.code === 'not-found') return null;
          throw error;
        }
      }
    };
  }
}

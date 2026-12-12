import { describe, expect, it } from 'vitest';
import { sha256Hex, type AssetStore } from '../src/data/assets';
import { memoryStore } from '../src/data/keyValue';
import { LibraryRepository, type SnapshotService } from '../src/data/repository';
import { addFavorite, purgeTrash, restoreFromTrash, trashFavorites, updateFavorite } from '../src/domain/library';
import type { AssetRef } from '../src/domain/types';
import { ServerError, type SyncTransport } from '../src/sync/transport';
import { SyncService } from '../src/sync/service';
import { createVault, decodeHeader, encodeHeader, formatRecovery, openJson, parseRecovery, unlockVault, VaultError } from '../src/sync/vault';

/** Server im Speicher mit demselben Verhalten wie Protokoll v1 (Blöcke mit Marke, Bilder). */
class MemoryServer {
  blocks: { cursor: number; device: string; data: Uint8Array<ArrayBuffer> }[] = [];
  images = new Map<string, Uint8Array<ArrayBuffer>>();
  /** Größtes Bild, das der Server annimmt (wie FAVGRID_BILD_MAX_MB). */
  imageLimit = Infinity;

  transport(device: string): SyncTransport {
    return {
      device,
      pull: async (cursor) => {
        const blocks = this.blocks.filter((b) => b.cursor > cursor).slice(0, 2);
        const last = blocks.at(-1)?.cursor ?? cursor;
        return { blocks: blocks.map((b) => ({ ...b, time: 0 })), cursor: last, more: this.blocks.some((b) => b.cursor > last) };
      },
      push: async (data) => {
        const cursor = this.blocks.length + 1;
        this.blocks.push({ cursor, device, data });
        return cursor;
      },
      missingImages: async (ids) => ids.filter((id) => !this.images.has(id)),
      putImage: async (id, data) => {
        if (data.byteLength > this.imageLimit) throw new ServerError('too-large', 'Bild zu groß');
        this.images.set(id, data);
      },
      getImage: async (id) => this.images.get(id) ?? null
    };
  }
}

function memoryAssets(): AssetStore & { blobs: Map<string, Blob> } {
  const blobs = new Map<string, Blob>();
  return {
    blobs,
    async putBlob(blob) {
      const ref = await sha256Hex(await blob.arrayBuffer());
      blobs.set(ref, blob);
      return ref;
    },
    async putDataUrl() {
      return null;
    },
    async get(ref) {
      return blobs.get(ref) ?? null;
    },
    async has(ref) {
      return blobs.has(ref);
    },
    async allRefs() {
      return [...blobs.keys()];
    },
    async remove(refs: AssetRef[]) {
      refs.forEach((r) => blobs.delete(r));
    }
  };
}

const snapshots = (): SnapshotService & { created: string[] } => {
  const created: string[] = [];
  return { created, create: async (reason) => void created.push(reason), lastTime: async () => Date.now(), prune: async () => undefined };
};

/** Ein Gerät mit eigener Bibliothek; der Transport geht an den gemeinsamen Speicher-Server. */
function device(server: MemoryServer, name: string) {
  const kv = memoryStore();
  const assets = memoryAssets();
  const snaps = snapshots();
  const repository = new LibraryRepository({ kv, assets, snapshots: snaps, defaultGroupName: () => 'Favoriten' });
  const service = new SyncService({
    kv,
    assets,
    library: { read: () => repository.readWithSync(), merge: (fn, o) => repository.mergeRemote(fn, o) },
    hasAccess: async () => true
  });
  // Den Server-Transport durch den Speicher-Server ersetzen, alles andere bleibt echt.
  service.server = () =>
    ({ transport: () => server.transport(name) }) as unknown as ReturnType<SyncService['server']>;
  return { kv, assets, repository, service, snaps };
}

async function connect(dev: ReturnType<typeof device>, root: Uint8Array<ArrayBuffer>, adopt: boolean, name: string): Promise<void> {
  const access = { tresor: 't', geraet: name, token: 'x', kopf: '' };
  await (dev.service as unknown as { connect: (...a: unknown[]) => Promise<void> }).connect('https://sync.test', access, name, root, adopt);
}

describe('Tresor', () => {
  it('öffnet mit Passphrase und Wiederherstellungsschlüssel, lehnt Falsches ab', async () => {
    const vault = await createVault('richtig lang genug', { m: 256, t: 1 });
    const header = decodeHeader(encodeHeader(vault.header));
    expect(await unlockVault(header, { passphrase: 'richtig lang genug' })).toEqual(vault.root);
    expect(await unlockVault(header, { recovery: vault.recoveryCode.toLowerCase() })).toEqual(vault.root);
    await expect(unlockVault(header, { passphrase: 'falsch' })).rejects.toBeInstanceOf(VaultError);
  });

  it('Wiederherstellungsschlüssel ist umkehrbar und verzeiht O/0 und I/1', () => {
    const bytes = new Uint8Array(20).map((_, i) => i * 13);
    const code = formatRecovery(bytes);
    expect(parseRecovery(code)).toEqual(bytes);
    expect(parseRecovery(code.replace(/0/g, 'O').replace(/1/g, 'I'))).toEqual(bytes);
  });
});

describe('Abgleich zweier Geräte über einen Transport', () => {
  it('zweites Gerät übernimmt den Stand, Änderungen und Bilder laufen in beide Richtungen', async () => {
    const server = new MemoryServer();
    const vault = await createVault('passphrase lang', { m: 256, t: 1 });
    const a = device(server, 'A');
    const b = device(server, 'B');

    const iconRef = await a.assets.putBlob(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
    await a.repository.mutate((lib) => {
      const f = addFavorite(lib, { url: 'https://eins.de/' }, 100);
      f.icon = { mode: 'custom', ref: iconRef, originalRef: iconRef } as typeof f.icon;
      addFavorite(lib, { url: 'https://zwei.de/' }, 100);
    });
    await b.repository.mutate((lib) => void addFavorite(lib, { url: 'https://nur-auf-b.de/' }, 100));

    await connect(a, vault.root, false, 'A');
    expect(await a.service.run()).toBe('done');
    expect(server.blocks).toHaveLength(1);
    // Der Server sieht nur Chiffrat.
    expect(new TextDecoder().decode(server.blocks[0]!.data)).not.toContain('eins.de');

    await connect(b, vault.root, true, 'B');
    expect(await b.service.run()).toBe('done');
    const libB = await b.repository.load();
    expect(libB.favorites.map((f) => f.url).sort()).toEqual(['https://eins.de/', 'https://zwei.de/']);
    expect(b.snaps.created).toContain('before-sync');
    expect(await b.assets.has(iconRef)).toBe(true);
    // B hat nichts Eigenes gesendet: der übernommene Stand geht nicht zurück.
    expect(server.blocks).toHaveLength(1);

    const zwei = libB.favorites.find((f) => f.url === 'https://zwei.de/')!;
    await b.repository.mutate((lib) => void updateFavorite(lib, zwei.id, { alias: 'Von B' }, 200));
    await b.service.run();
    expect(server.blocks).toHaveLength(2);
    const sent = (await openJson(await (await import('../src/sync/vault')).deriveKeys(vault.root), server.blocks[1]!.data)) as {
      changes: { fields: { field: string }[] };
    };
    expect(sent.changes.fields.map((f) => f.field)).toEqual(['alias']);

    await a.service.run();
    expect((await a.repository.load()).favorites.find((f) => f.id === zwei.id)?.alias).toBe('Von B');
    // A sendet die empfangene Änderung nicht zurück.
    expect(server.blocks).toHaveLength(2);
  });

  it('ein zu großes Bild wird übersprungen und genannt, der Abgleich läuft durch (HELF-477)', async () => {
    const server = new MemoryServer();
    server.imageLimit = 1000;
    const vault = await createVault('passphrase lang', { m: 256, t: 1 });
    const a = device(server, 'A');
    const small = await a.assets.putBlob(new Blob([new Uint8Array(10)], { type: 'image/png' }));
    const big = await a.assets.putBlob(new Blob([new Uint8Array(5000).fill(7)], { type: 'image/png' }));
    await a.repository.mutate((lib) => {
      addFavorite(lib, { url: 'https://klein.de/' }, 100).icon = { mode: 'custom', ref: small, originalRef: null } as never;
      addFavorite(lib, { url: 'https://gross.de/' }, 100).icon = { mode: 'custom', ref: big, originalRef: null } as never;
    });
    await connect(a, vault.root, false, 'A');
    expect(await a.service.run()).toBe('done');
    const status = await a.service.status();
    expect(status.lastError).toBeNull();
    expect(status.lastResult).toMatchObject({ imagesOut: 1, imagesTooLarge: 1 });
    expect(server.images.size).toBe(1);
    // Der nächste Lauf nennt das zu große Bild weiter, ohne es erneut hochzuladen.
    await a.service.run();
    expect((await a.service.status()).lastResult).toMatchObject({ imagesOut: 0, imagesTooLarge: 1 });
  });

  it('meldet einen falschen Schlüssel als Fehler im Zustand', async () => {
    const server = new MemoryServer();
    const a = device(server, 'A');
    const b = device(server, 'B');
    await connect(a, (await createVault('eins eins eins', { m: 256, t: 1 })).root, false, 'A');
    await a.repository.mutate((lib) => void addFavorite(lib, { url: 'https://x.de/' }, 1));
    await a.service.run();
    await connect(b, (await createVault('zwei zwei zwei', { m: 256, t: 1 })).root, true, 'B');
    expect(await b.service.run()).toBe('failed');
    expect((await b.service.status()).lastError?.code).toBe('bad-data');
    expect((await b.repository.load()).favorites).toHaveLength(0);
  });
});

describe('Regeln für eingehende Änderungen (HELF-457)', () => {
  async function pair() {
    const server = new MemoryServer();
    const vault = await createVault('passphrase lang', { m: 256, t: 1 });
    const a = device(server, 'A');
    const b = device(server, 'B');
    await a.repository.mutate((lib) => void addFavorite(lib, { url: 'https://start.de/' }, 100));
    await connect(a, vault.root, false, 'A');
    await a.service.run();
    await connect(b, vault.root, true, 'B');
    await b.service.run();
    return { server, a, b };
  }

  const addMany = (dev: ReturnType<typeof device>, count: number) =>
    dev.repository.mutate((lib) => {
      for (let i = 0; i < count; i++) addFavorite(lib, { url: `https://neu-${i}.de/` }, 200 + i);
    });

  it('bis zu zehn Änderungen kommen ohne Frage', async () => {
    const { a, b } = await pair();
    await addMany(a, 10);
    await a.service.run();
    expect(await b.service.run()).toBe('done');
    expect((await b.repository.load()).favorites).toHaveLength(11);
    expect(await b.service.review()).toBeNull();
  });

  it('mehr als zehn warten auf Zustimmung, eigene Änderungen gehen trotzdem hinaus', async () => {
    const { server, a, b } = await pair();
    await addMany(a, 11);
    await a.service.run();
    await b.repository.mutate((lib) => void addFavorite(lib, { url: 'https://von-b.de/' }, 300));
    const blocksBefore = server.blocks.length;
    expect(await b.service.run()).toBe('done');
    const review = await b.service.review();
    expect(review?.added).toHaveLength(11);
    expect((await b.repository.load()).favorites.map((f) => f.url)).toEqual(expect.not.arrayContaining(['https://neu-0.de/']));
    expect(server.blocks.length).toBe(blocksBefore + 1);
    expect((await b.service.status()).lastResult?.held).toBe(11);

    // Ein weiterer Abgleich fragt weiter, statt still zu übernehmen.
    await b.service.run();
    expect((await b.repository.load()).favorites).toHaveLength(2);

    expect(await b.service.settleReview('accept')).toBe('done');
    expect((await b.repository.load()).favorites).toHaveLength(13);
    expect(await b.service.review()).toBeNull();
  });

  it('Verwerfen überspringt den Schub endgültig, spätere Änderungen kommen wieder', async () => {
    const { a, b } = await pair();
    await addMany(a, 12);
    await a.service.run();
    await b.service.run();
    expect(await b.service.settleReview('discard')).toBe('done');
    expect((await b.repository.load()).favorites).toHaveLength(1);
    expect(await b.service.review()).toBeNull();

    await a.repository.mutate((lib) => void addFavorite(lib, { url: 'https://danach.de/' }, 900));
    await a.service.run();
    await b.service.run();
    expect((await b.repository.load()).favorites.map((f) => f.url)).toContain('https://danach.de/');
  });

  it('endgültig Gelöschtes bleibt im Papierkorb des anderen Geräts und geht nicht zurück', async () => {
    const { server, a, b } = await pair();
    const start = (await a.repository.load()).favorites[0]!;
    await a.repository.mutate((lib) => void trashFavorites(lib, [start.id], 400));
    await a.service.run();
    await b.service.run();
    expect((await b.repository.load()).trash.map((e) => e.id)).toEqual([start.id]);

    await a.repository.mutate((lib) => void purgeTrash(lib, 'all'));
    await a.service.run();
    await b.service.run();
    const trashB = (await b.repository.load()).trash;
    expect(trashB).toHaveLength(1);
    expect(trashB[0]).toMatchObject({ id: start.id, removedBySync: true });

    // B sendet den Eintrag nicht zurück: A bleibt leer.
    const blocks = server.blocks.length;
    await b.service.run();
    expect(server.blocks.length).toBe(blocks);
    await a.service.run();
    expect((await a.repository.load()).trash).toHaveLength(0);

    // Zurückholen auf B gilt wieder überall.
    await b.repository.mutate((lib) => void restoreFromTrash(lib, [start.id], 500));
    await b.service.run();
    await a.service.run();
    expect((await a.repository.load()).favorites.map((f) => f.id)).toContain(start.id);
  });

  it('auch ein Favorit, der aktiv war, landet beim Entfernen im Papierkorb', async () => {
    const { a, b } = await pair();
    const start = (await a.repository.load()).favorites[0]!;
    // Löschen ohne Papierkorb auf A (wie ein Leeren direkt nach dem Verschieben).
    await a.repository.mutate((lib) => {
      trashFavorites(lib, [start.id], 400);
      purgeTrash(lib, 'all');
    });
    await a.service.run();
    await b.service.run();
    const libB = await b.repository.load();
    expect(libB.favorites).toHaveLength(0);
    expect(libB.trash[0]).toMatchObject({ id: start.id, kind: 'favorite', removedBySync: true });
  });
});

describe('Zählung der Rückfrage', () => {
  it('eine entfernte Gruppe zählt mit allen ihren Favoriten', async () => {
    const { reviewOf, reviewSize } = await import('../src/sync/review');
    const { addGroup, trashGroup } = await import('../src/domain/library');
    const { normalizeLibrary } = await import('../src/data/normalize');
    const before = normalizeLibrary({}, 'Favoriten', 1);
    const group = addGroup(before, { name: 'Viele', icon: '📁', color: '#888' }, 1);
    for (let i = 0; i < 12; i++) addFavorite(before, { url: `https://g${i}.de/`, groupId: group.id }, 2);
    const after = structuredClone(before);
    trashGroup(after, group.id, 3);
    const summary = reviewOf(before, after);
    expect(summary.removed).toHaveLength(13);
    expect(reviewSize(summary)).toBe(13);
    expect(reviewSize(reviewOf(after, after))).toBe(0);
  });
});

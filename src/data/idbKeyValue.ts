/**
 * Schlüssel-Wert-Speicher in IndexedDB für die Webseite (Gegenstück zu chrome.storage.local).
 * Änderungen melden sich im eigenen Tab und über einen BroadcastChannel in allen anderen
 * Tabs derselben Herkunft, wie chrome.storage.onChanged es in der Erweiterung tut.
 */
import type { ChangeListener, KeyValueStore } from './keyValue';

const STORE = 'kv';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('indexeddb request failed'));
  });
}

export function indexedDbStore(name: string): KeyValueStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        db = null;
        reject(req.error);
      };
    });
    return db;
  };
  const listeners = new Set<ChangeListener>();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`${name}:changes`) : null;
  const notify = (changes: Parameters<ChangeListener>[0]): void => listeners.forEach((l) => l(changes));
  // Andere Tabs schicken nur die Schlüssel; die Werte liest jeder selbst nach.
  channel?.addEventListener('message', (event: MessageEvent<string[]>) => {
    void store.get(event.data).then((values) => notify(Object.fromEntries(event.data.map((k) => [k, { newValue: values[k] }]))));
  });

  const store: KeyValueStore = {
    async get(keys) {
      const tx = (await open()).transaction(STORE, 'readonly').objectStore(STORE);
      const values = await Promise.all(keys.map((k) => request(tx.get(k))));
      const out: Record<string, unknown> = {};
      keys.forEach((k, i) => {
        if (values[i] !== undefined) out[k] = values[i];
      });
      return out;
    },
    async set(items) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      const os = tx.objectStore(STORE);
      for (const [k, v] of Object.entries(items)) {
        if (v === undefined || v === null) os.delete(k);
        else os.put(v, k);
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexeddb write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexeddb write aborted'));
      });
      notify(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { newValue: v ?? undefined }])));
      channel?.postMessage(Object.keys(items));
    },
    onChanged(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  return store;
}

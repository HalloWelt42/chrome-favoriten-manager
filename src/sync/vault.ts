/**
 * Tresor: Schlüssel und Verschlüsselung für den Sync, nur mit WebCrypto und Argon2id.
 *
 * - Ein zufälliger Datenschlüssel (32 Byte) ist die Wurzel. Aus ihm entstehen über HKDF der
 *   Schlüssel für Inhalte (AES-256-GCM) und der für Bildkennungen (HMAC-SHA-256).
 * - Die Passphrase wird mit Argon2id (64 MB) zum Schlüssel-Schlüssel; der wickelt nur den
 *   Datenschlüssel ein. Ein Wiederherstellungsschlüssel (160 Bit Zufall) wickelt ihn ein zweites Mal.
 * - Der Kopf (Ableitungsparameter und eingewickelte Schlüssel) liegt beim Server. Ohne
 *   Passphrase oder Wiederherstellungsschlüssel ist er wertlos.
 * - Jeder Block: 12 Byte Zufalls-IV, dann AES-GCM-Chiffrat mit Kennzeichnung der Art.
 */
import { argon2id } from 'hash-wasm';

export const VAULT_VERSION = 1;

export interface KdfParams {
  alg: 'argon2id';
  /** Speicher in KiB. */
  m: number;
  t: number;
  p: number;
  salt: string;
}

export interface VaultHeader {
  v: typeof VAULT_VERSION;
  kdf: KdfParams;
  /** Datenschlüssel, mit der Passphrase eingewickelt (IV + Chiffrat, base64). */
  pass: string;
  /** Datenschlüssel, mit dem Wiederherstellungsschlüssel eingewickelt. */
  recovery: string;
}

export interface VaultKeys {
  content: CryptoKey;
  images: CryptoKey;
}

/** Art eines verschlüsselten Inhalts; geht als zusätzliche Daten in AES-GCM ein. */
export type Purpose = 'block' | 'image' | 'wrap';

const DEFAULT_KDF = { m: 64 * 1024, t: 3, p: 1 };
const RECOVERY_BYTES = 20;
const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const enc = new TextEncoder();

export class VaultError extends Error {
  constructor(readonly code: 'wrong-secret' | 'bad-header' | 'bad-data') {
    super(code);
  }
}

// -- Hilfen --------------------------------------------------------------------------------

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function random(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

async function hkdf(root: Uint8Array<ArrayBuffer>, info: string, usage: 'aes' | 'hmac'): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', root, 'HKDF', false, ['deriveKey']);
  const params = { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) };
  return usage === 'aes'
    ? crypto.subtle.deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    : crypto.subtle.deriveKey(params, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
}

async function seal(key: CryptoKey, purpose: Purpose, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = random(12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`favgrid:${purpose}`) }, key, data));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return out;
}

async function open(key: CryptoKey, purpose: Purpose, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (data.length < 29) throw new VaultError('bad-data');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.subarray(0, 12), additionalData: enc.encode(`favgrid:${purpose}`) },
      key,
      data.subarray(12)
    );
    return new Uint8Array(plain);
  } catch {
    throw new VaultError(purpose === 'wrap' ? 'wrong-secret' : 'bad-data');
  }
}

// -- Schlüssel-Schlüssel -------------------------------------------------------------------

async function passphraseKek(passphrase: string, kdf: KdfParams): Promise<CryptoKey> {
  const raw = await argon2id({
    password: passphrase.normalize('NFC'),
    salt: fromBase64(kdf.salt),
    iterations: kdf.t,
    parallelism: kdf.p,
    memorySize: kdf.m,
    hashLength: 32,
    outputType: 'binary'
  });
  return crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function recoveryKek(code: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return hkdf(code, 'favgrid-recovery-v1', 'aes');
}

/** Wiederherstellungsschlüssel als Gruppen zu vier Zeichen, ohne verwechselbare Zeichen. */
export function formatRecovery(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += RECOVERY_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.match(/.{1,4}/g)!.join('-');
}

export function parseRecovery(text: string): Uint8Array<ArrayBuffer> | null {
  const clean = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (clean.length !== Math.ceil((RECOVERY_BYTES * 8) / 5)) return null;
  const out = new Uint8Array(RECOVERY_BYTES);
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of clean) {
    const digit = RECOVERY_ALPHABET.indexOf(ch);
    if (digit < 0) return null;
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      out[i++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return out;
}

// -- Tresor --------------------------------------------------------------------------------

export async function deriveKeys(root: Uint8Array<ArrayBuffer>): Promise<VaultKeys> {
  return { content: await hkdf(root, 'favgrid-content-v1', 'aes'), images: await hkdf(root, 'favgrid-images-v1', 'hmac') };
}

export interface NewVault {
  header: VaultHeader;
  /** Datenschlüssel; bleibt im Gerät. */
  root: Uint8Array<ArrayBuffer>;
  recoveryCode: string;
}

export async function createVault(passphrase: string, kdf: Partial<Omit<KdfParams, 'alg' | 'salt'>> = {}): Promise<NewVault> {
  const root = random(32);
  const recovery = random(RECOVERY_BYTES);
  const params: KdfParams = { alg: 'argon2id', ...DEFAULT_KDF, ...kdf, salt: toBase64(random(16)) };
  const header: VaultHeader = {
    v: VAULT_VERSION,
    kdf: params,
    pass: toBase64(await seal(await passphraseKek(passphrase, params), 'wrap', root)),
    recovery: toBase64(await seal(await recoveryKek(recovery), 'wrap', root))
  };
  return { header, root, recoveryCode: formatRecovery(recovery) };
}

export function encodeHeader(header: VaultHeader): string {
  return toBase64(enc.encode(JSON.stringify(header)));
}

export function decodeHeader(text: string): VaultHeader {
  try {
    const raw = JSON.parse(new TextDecoder().decode(fromBase64(text))) as Partial<VaultHeader>;
    const kdf = raw.kdf;
    if (raw.v !== VAULT_VERSION || !kdf || kdf.alg !== 'argon2id' || typeof raw.pass !== 'string' || typeof raw.recovery !== 'string') {
      throw new Error('Kopf');
    }
    return raw as VaultHeader;
  } catch {
    throw new VaultError('bad-header');
  }
}

/** Öffnet den Tresor mit Passphrase oder Wiederherstellungsschlüssel; liefert den Datenschlüssel. */
export async function unlockVault(header: VaultHeader, secret: { passphrase: string } | { recovery: string }): Promise<Uint8Array<ArrayBuffer>> {
  if ('passphrase' in secret) return open(await passphraseKek(secret.passphrase, header.kdf), 'wrap', fromBase64(header.pass));
  const code = parseRecovery(secret.recovery);
  if (!code) throw new VaultError('wrong-secret');
  return open(await recoveryKek(code), 'wrap', fromBase64(header.recovery));
}

/** Neuer Kopf mit neuer Passphrase für denselben Datenschlüssel (Wiederherstellung bleibt). */
export async function rewrapPassphrase(header: VaultHeader, root: Uint8Array<ArrayBuffer>, passphrase: string): Promise<VaultHeader> {
  const kdf: KdfParams = { ...header.kdf, salt: toBase64(random(16)) };
  return { ...header, kdf, pass: toBase64(await seal(await passphraseKek(passphrase, kdf), 'wrap', root)) };
}

// -- Inhalte -------------------------------------------------------------------------------

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function sealJson(keys: VaultKeys, value: unknown): Promise<Uint8Array<ArrayBuffer>> {
  return seal(keys.content, 'block', await pipe(enc.encode(JSON.stringify(value)), new CompressionStream('gzip')));
}

export async function openJson(keys: VaultKeys, data: Uint8Array<ArrayBuffer>): Promise<unknown> {
  const plain = await pipe(await open(keys.content, 'block', data), new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Bild: Länge des Typs (1 Byte), Typ, Daten; verschlüsselt. */
export async function sealImage(keys: VaultKeys, type: string, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const typeBytes = enc.encode(type.slice(0, 255));
  const plain = new Uint8Array(1 + typeBytes.length + data.length);
  plain[0] = typeBytes.length;
  plain.set(typeBytes, 1);
  plain.set(data, 1 + typeBytes.length);
  return seal(keys.content, 'image', plain);
}

export async function openImage(keys: VaultKeys, data: Uint8Array<ArrayBuffer>): Promise<{ type: string; data: Uint8Array<ArrayBuffer> }> {
  const plain = await open(keys.content, 'image', data);
  const n = plain[0] ?? 0;
  return { type: new TextDecoder().decode(plain.subarray(1, 1 + n)), data: plain.slice(1 + n) };
}

/** Kennung eines Bilds auf dem Server: verrät nicht, welches Bild es ist. */
export async function imageId(keys: VaultKeys, ref: string): Promise<string> {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', keys.images, enc.encode(ref)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

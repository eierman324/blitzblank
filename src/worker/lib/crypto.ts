const enc = new TextEncoder();

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const hmacKeys = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let key = hmacKeys.get(secret);
  if (!key) {
    key = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    hmacKeys.set(secret, key);
  }
  return key;
}

/** HMAC-SHA256 als Hex. Gleiche Eingabe → gleicher Wert, ohne Secret nicht umkehrbar. */
export async function hmacHex(secret: string, message: string): Promise<string> {
  return toHex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(message)));
}

/** Zeitkonstanter Vergleich eines HMAC (für Webhook-Signaturen). */
export async function verifyHmacHex(secret: string, message: string | ArrayBuffer, expectedHex: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/i.test(expectedHex)) return false;
  const sig = new Uint8Array(expectedHex.length / 2);
  for (let i = 0; i < sig.length; i++) sig[i] = parseInt(expectedHex.slice(i * 2, i * 2 + 2), 16);
  const data = typeof message === 'string' ? enc.encode(message) : new Uint8Array(message);
  return crypto.subtle.verify('HMAC', await hmacKey(secret), sig, data);
}

export async function sha256Hex(data: string | ArrayBuffer): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
}

export function randomToken(bytes = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function randomHex(bytes = 12): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Genau 32 gut unterscheidbare Zeichen (ohne 0/O, 1/I), daher unverzerrt per `& 31`. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;

export function randomCode(length = CODE_LENGTH): string {
  let out = '';
  for (const b of crypto.getRandomValues(new Uint8Array(length))) out += CODE_ALPHABET[b & 31];
  return out;
}

/** Base64 für Basic Auth, korrekt auch bei Umlauten. */
export function base64Utf8(text: string): string {
  let bin = '';
  for (const b of enc.encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}

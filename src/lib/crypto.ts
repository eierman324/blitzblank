const enc = new TextEncoder();

const toHex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** HMAC-SHA256 mit geheimem Pepper: gleiche Eingabe ergibt gleichen Hash, ist aber ohne Pepper nicht rueckrechenbar. */
export async function hmacHex(pepper: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

export async function sha256Hex(message: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(message)));
}

export function randomToken(bytes = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

// Genau 32 Zeichen ohne Verwechslungsgefahr (kein 0/O, 1/I), daher unverzerrt per "& 31"
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCode(length = 8): string {
  return [...crypto.getRandomValues(new Uint8Array(length))].map((b) => CODE_ALPHABET[b & 31]).join('');
}

/** Base64 fuer Basic Auth, korrekt auch bei Umlauten im Benutzernamen. */
export function base64Utf8(text: string): string {
  return btoa(String.fromCharCode(...enc.encode(text)));
}

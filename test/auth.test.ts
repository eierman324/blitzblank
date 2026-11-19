import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { isOwnServerUrl, NEXTCLOUD_USER_AGENT, NextcloudError, pollFlow, startFlow, type FetchLike } from '../src/worker/auth/nextcloud';
import { extractCode, parseMessages, verifySignature, waMeLink } from '../src/worker/auth/whatsapp';
import { CODE_ALPHABET, randomCode } from '../src/worker/lib/crypto';

const BASE = 'https://nextcloud-gyu.tuebingen.schule/nextcloud';

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Anmeldecode', () => {
  it('hat 8 Zeichen aus dem eindeutigen Alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const code = randomCode();
      expect(code).toHaveLength(8);
      expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    }
  });

  it('wird aus der WhatsApp-Nachricht gelesen', () => {
    expect(extractCode('Blitzblank-Code: ABCD2345')).toBe('ABCD2345');
    expect(extractCode('blitzblank-code: abcd2345')).toBe('ABCD2345');
    expect(extractCode('  ABCD2345 ')).toBe('ABCD2345');
    expect(extractCode('Hallo')).toBeNull();
    expect(extractCode('ABCD23450')).toBeNull(); // zu lang
    expect(extractCode('ABCD0OI1')).toBeNull(); // Zeichen außerhalb des Alphabets
  });

  it('wa.me-Link enthält Nummer und vorbereiteten Text', () => {
    expect(waMeLink('+49 151 2345', 'ABCD2345')).toBe('https://wa.me/491512345?text=Blitzblank-Code%3A%20ABCD2345');
  });
});

describe('WhatsApp-Webhook', () => {
  const secret = 'app-secret';
  const bytes = new TextEncoder().encode('{"entry":[]}');
  const body = bytes.buffer.slice(0) as ArrayBuffer;
  const sign = (data: Uint8Array) => 'sha256=' + createHmac('sha256', secret).update(data).digest('hex');

  it('prüft die Signatur über den rohen Body', async () => {
    expect(await verifySignature(secret, body, sign(bytes))).toBe(true);
    expect(await verifySignature(secret, body, sign(new TextEncoder().encode('anders')))).toBe(false);
    expect(await verifySignature(secret, body, null)).toBe(false);
    expect(await verifySignature(secret, body, 'sha256=zz')).toBe(false);
  });

  it('liest nur Textnachrichten', () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  { from: '4915112345678', type: 'text', text: { body: 'Blitzblank-Code: ABCD2345' } },
                  { from: '4915100000000', type: 'image', image: {} },
                ],
                statuses: [{ id: 'x' }],
              },
            },
          ],
        },
      ],
    };
    expect(parseMessages(payload)).toEqual([{ from: '4915112345678', text: 'Blitzblank-Code: ABCD2345' }]);
    expect(parseMessages(null)).toEqual([]);
    expect(parseMessages({ entry: 'kaputt' })).toEqual([]);
  });
});

describe('Nextcloud Login Flow v2', () => {
  it('akzeptiert nur URLs auf dem eigenen Server unterhalb des Basis-Pfads', () => {
    expect(isOwnServerUrl(BASE, `${BASE}/login/v2/poll`)).toBe(true);
    expect(isOwnServerUrl(BASE, 'https://nextcloud-gyu.tuebingen.schule/anderes/login')).toBe(false);
    expect(isOwnServerUrl(BASE, 'https://evil.example/nextcloud/login/v2/poll')).toBe(false);
    expect(isOwnServerUrl(BASE, 'http://nextcloud-gyu.tuebingen.schule/nextcloud/login/v2/poll')).toBe(false);
  });

  it('User-Agent ist ein gültiger Header-Wert (nur ASCII)', () => {
    expect(() => new Headers({ 'user-agent': NEXTCLOUD_USER_AGENT })).not.toThrow();
    expect(NEXTCLOUD_USER_AGENT).toMatch(/^Blitzblank/);
  });

  it('startet den Flow und lehnt fremde Poll-URLs ab', async () => {
    const ok: FetchLike = async () => jsonResponse({ poll: { token: 't', endpoint: `${BASE}/login/v2/poll` }, login: `${BASE}/login/v2/flow/abc` });
    await expect(startFlow(BASE, ok)).resolves.toEqual({ loginUrl: `${BASE}/login/v2/flow/abc`, pollToken: 't', pollEndpoint: `${BASE}/login/v2/poll` });

    const evil: FetchLike = async () => jsonResponse({ poll: { token: 't', endpoint: 'https://evil.example/poll' }, login: `${BASE}/login/v2/flow/abc` });
    await expect(startFlow(BASE, evil)).rejects.toBeInstanceOf(NextcloudError);
  });

  it('wartet, solange der Zugriff nicht gewährt ist', async () => {
    const pending: FetchLike = async () => new Response('', { status: 404 });
    await expect(pollFlow(BASE, `${BASE}/login/v2/poll`, 't', pending)).resolves.toBeNull();
  });

  it('holt die ID und widerruft das App-Passwort sofort', async () => {
    const calls: { url: string; method: string; auth: string | null }[] = [];
    const fetchMock = vi.fn<FetchLike>(async (url, init) => {
      const headers = new Headers(init?.headers);
      calls.push({ url, method: init?.method ?? 'GET', auth: headers.get('authorization') });
      if (url.endsWith('/login/v2/poll')) return jsonResponse({ server: 'https://evil.example', loginName: 'max.muster', appPassword: 'geheim' });
      if (url.includes('/cloud/user')) return jsonResponse({ ocs: { data: { id: 'max.muster', displayname: 'Max' } } });
      if (url.includes('/core/apppassword')) return jsonResponse({ ocs: {} });
      return new Response('', { status: 500 });
    });

    await expect(pollFlow(BASE, `${BASE}/login/v2/poll`, 't', fetchMock)).resolves.toBe('max.muster');
    const expectedAuth = 'Basic ' + Buffer.from('max.muster:geheim').toString('base64');
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ['POST', `${BASE}/login/v2/poll`],
      ['GET', `${BASE}/ocs/v2.php/cloud/user?format=json`],
      ['DELETE', `${BASE}/ocs/v2.php/core/apppassword?format=json`],
    ]);
    // Das "server"-Feld aus der Antwort wird ignoriert; Zugangsdaten gehen nur an den eigenen Server
    expect(calls.every((c) => c.url.startsWith(BASE))).toBe(true);
    expect(calls[2]!.auth).toBe(expectedAuth);
  });

  it('widerruft auch, wenn die ID-Abfrage fehlschlägt', async () => {
    const methods: string[] = [];
    const fetchMock: FetchLike = async (url, init) => {
      methods.push(`${init?.method ?? 'GET'} ${url.split('/').slice(-2).join('/')}`);
      if (url.endsWith('/login/v2/poll')) return jsonResponse({ loginName: 'a', appPassword: 'b' });
      if (url.includes('/cloud/user')) return new Response('', { status: 500 });
      return jsonResponse({});
    };
    await expect(pollFlow(BASE, `${BASE}/login/v2/poll`, 't', fetchMock)).rejects.toMatchObject({ message: 'user_500' });
    expect(methods.some((m) => m.startsWith('DELETE'))).toBe(true);
  });

  it('meldet einen fehlgeschlagenen Widerruf ausdrücklich', async () => {
    const fetchMock: FetchLike = async (url) => {
      if (url.endsWith('/login/v2/poll')) return jsonResponse({ loginName: 'a', appPassword: 'b' });
      if (url.includes('/cloud/user')) return jsonResponse({ ocs: { data: { id: 'a' } } });
      return new Response('', { status: 503 });
    };
    await expect(pollFlow(BASE, `${BASE}/login/v2/poll`, 't', fetchMock)).rejects.toMatchObject({ revokeFailed: true });
  });
});

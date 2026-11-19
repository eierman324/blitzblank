import { afterEach, describe, expect, it, vi } from 'vitest';
import { codeOutcome, REPLIES, sendReply } from '../src/worker/auth/whatsapp';
import type { Env } from '../src/worker/env';

describe('Eingehender Code', () => {
  it('verknüpft einen offenen Ablauf', () => {
    expect(codeOutcome({ phone_hash: null }, 'h1')).toBe('verknuepft');
  });
  it('bleibt bei wiederholter Zustellung derselben Nummer still', () => {
    expect(codeOutcome({ phone_hash: 'h1' }, 'h1')).toBe('wiederholung');
    expect(REPLIES.wiederholung).toBeNull();
  });
  it('lehnt einen Code ab, den schon eine andere Nummer geschickt hat', () => {
    expect(codeOutcome({ phone_hash: 'h2' }, 'h1')).toBe('andere_nummer');
  });
  it('erkennt unbekannte oder abgelaufene Codes', () => {
    expect(codeOutcome(null, 'h1')).toBe('unbekannt');
  });
});

describe('Antwort per WhatsApp', () => {
  afterEach(() => vi.unstubAllGlobals());

  const env = {
    WHATSAPP_ACCESS_TOKEN: 'token',
    WHATSAPP_PHONE_NUMBER_ID: '123456',
    WHATSAPP_GRAPH_VERSION: 'v27.0',
    WHATSAPP_REPLIES: 'true',
  } as unknown as Env;

  it('schreibt standardmäßig nie zurück, auch mit Token (kostet sonst Geld)', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendReply({ ...env, WHATSAPP_REPLIES: 'false' } as Env, '4915112345678', 'Hallo');
    await sendReply({ ...env, WHATSAPP_REPLIES: undefined } as unknown as Env, '4915112345678', 'Hallo');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('schickt Text im Format der Cloud API an die eigene Nummer-ID', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendReply(env, '4915112345678', 'Hallo');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v27.0/123456/messages');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer token');
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '+4915112345678',
      type: 'text',
      text: { body: 'Hallo' },
    });
  });

  it('antwortet nicht ohne Zugangsdaten und schluckt Fehler', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('netz');
    });
    vi.stubGlobal('fetch', fetchMock);
    await sendReply({ ...env, WHATSAPP_ACCESS_TOKEN: undefined } as Env, '49151', 'x');
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(sendReply(env, '49151', 'x')).resolves.toBeUndefined();
  });
});

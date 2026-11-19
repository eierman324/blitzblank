/**
 * WhatsApp Cloud API (Meta): Webhook für eingehende Nachrichten.
 * Der Schüler schickt per wa.me-Link seinen Code; wir verknüpfen den Code mit dem Hash seiner Nummer.
 */
import type { Env } from '../env';
import { CODE_ALPHABET, CODE_LENGTH, verifyHmacHex } from '../lib/crypto';

export interface IncomingMessage {
  /** Absendernummer (wa_id), nur Ziffern. */
  from: string;
  text: string;
}

const CODE_RE = new RegExp(`(?:^|[^A-Z0-9])([${CODE_ALPHABET}]{${CODE_LENGTH}})(?=$|[^A-Z0-9])`);

/** Sucht einen Anmeldecode in einer Nachricht (Groß/Klein egal). */
export function extractCode(text: string): string | null {
  const m = CODE_RE.exec(text.toUpperCase());
  return m ? m[1]! : null;
}

/** Prüft die Signatur `X-Hub-Signature-256: sha256=<hex>` über den rohen Body. */
export async function verifySignature(appSecret: string, rawBody: ArrayBuffer, header: string | null): Promise<boolean> {
  if (!header?.startsWith('sha256=')) return false;
  return verifyHmacHex(appSecret, rawBody, header.slice('sha256='.length));
}

/** Holt Textnachrichten aus einem Webhook-Payload; alles andere (Status-Updates usw.) wird ignoriert. */
export function parseMessages(payload: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  const entries = (payload as { entry?: unknown })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const messages = (change as { value?: { messages?: unknown } })?.value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const msg of messages) {
        const m = msg as { from?: unknown; type?: unknown; text?: { body?: unknown } };
        if (typeof m.from !== 'string' || m.type !== 'text' || typeof m.text?.body !== 'string') continue;
        const from = m.from.replace(/\D/g, '');
        if (from) out.push({ from, text: m.text.body });
      }
    }
  }
  return out;
}

export function waMeLink(number: string, code: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(`Blitzblank-Code: ${code}`)}`;
}

export type CodeOutcome = 'verknuepft' | 'wiederholung' | 'andere_nummer' | 'unbekannt';

/**
 * Was eine eingehende Code-Nachricht bewirkt. Meta stellt Webhooks bei Fehlern bis zu 7 Tage
 * erneut zu – eine wiederholte Zustellung derselben Nachricht muss still bleiben.
 */
export function codeOutcome(flow: { phone_hash: string | null } | null, phoneHash: string): CodeOutcome {
  if (!flow) return 'unbekannt';
  if (flow.phone_hash === phoneHash) return 'wiederholung';
  if (flow.phone_hash) return 'andere_nummer';
  return 'verknuepft';
}

export const REPLIES: Record<CodeOutcome | 'kein_code', string | null> = {
  verknuepft: '✅ Code bestätigt! Geh zurück zu Blitzblank, es geht dort automatisch weiter.\n\nWarst du das nicht? Dann ignoriere diese Nachricht.',
  wiederholung: null,
  andere_nummer: 'Dieser Code wurde schon von einer anderen Nummer geschickt. Starte die Anmeldung auf der Blitzblank-Seite bitte neu.',
  unbekannt: 'Dieser Code ist unbekannt oder abgelaufen. Starte die Anmeldung auf der Blitzblank-Seite bitte neu.',
  kein_code: 'Hi! Schick mir bitte nur den Code von der Blitzblank-Seite, dann geht es dort automatisch weiter.',
};

/**
 * Antwortet per WhatsApp – nur wenn ausdrücklich eingeschaltet (WHATSAPP_REPLIES="true") und
 * Zugangsdaten hinterlegt sind. Standard: Blitzblank empfängt nur und schreibt nie zurück.
 * Fehler werden geschluckt.
 */
export async function sendReply(env: Env, to: string, body: string): Promise<void> {
  if (env.WHATSAPP_REPLIES !== 'true') return;
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return;
  const version = env.WHATSAPP_GRAPH_VERSION || 'v27.0';
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: `+${to.replace(/\D/g, '')}`,
        type: 'text',
        text: { body },
      }),
    });
    if (!res.ok) console.warn('whatsapp_reply_failed', res.status);
  } catch {
    console.warn('whatsapp_reply_failed');
  }
}

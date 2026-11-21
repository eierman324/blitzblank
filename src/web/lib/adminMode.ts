/**
 * Admin-Modus: Admin-Funktionen direkt in der normalen Oberfläche.
 * Wird nur auf diesem Gerät gespeichert und wirkt nur für Admins.
 * QR-Schlüssel kommen aus dem Admin-Bereich (Admins kennen sie ohnehin), so lässt sich ohne Scannen
 * bewerten, melden und abstimmen.
 */
import { useEffect, useState } from 'preact/hooks';
import { api } from './api';
import { useSession } from './session';

const KEY = 'bb.adminMode';
const listeners = new Set<() => void>();
let enabled = read();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminMode(on: boolean): void {
  enabled = on;
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* nur für diese Sitzung */
  }
  listeners.forEach((l) => l());
}

/** Ist der Admin-Modus an (und die Person wirklich Admin)? */
export function useAdminMode(): boolean {
  const { me } = useSession();
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return enabled && me?.role === 'admin';
}

/** Schalterstellung unabhängig von der Rolle (für den Schalter selbst) */
export function useAdminModeSwitch(): [boolean, (on: boolean) => void] {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return [enabled, setAdminMode];
}

let keys: Promise<Map<string, string>> | null = null;

/** QR-Schlüssel aller Toiletten (einmal pro Sitzung geladen) */
function loadKeys(): Promise<Map<string, string>> {
  keys ??= api.admin.toilets().then(
    (r) => new Map(r.toilets.map((t) => [t.slug, new URL(t.qrUrl).searchParams.get('k') ?? ''])),
    () => ((keys = null), new Map<string, string>()),
  );
  return keys;
}

/** Im Admin-Modus: der QR-Schlüssel dieser Toilette, sonst null */
export function useAdminQrKey(slug: string): string | null {
  const on = useAdminMode();
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    if (!on || !slug) return setKey(null);
    let alive = true;
    void loadKeys().then((m) => alive && setKey(m.get(slug) || null));
    return () => {
      alive = false;
    };
  }, [on, slug]);
  return on ? key : null;
}

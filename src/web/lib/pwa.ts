/**
 * Web-App auf dem Home-Bildschirm: Erkennung und Installations-Dialog.
 *
 * Auf dem Handy muss Blitzblank als Web-App vom Home-Bildschirm laufen. Nur dort bleibt man
 * dauerhaft angemeldet (auf dem iPhone haben Safari und Home-Bildschirm-Apps getrennte Cookies)
 * und scannt QR-Codes mit dem eingebauten Scanner direkt in der App.
 */
import { useEffect, useState } from 'preact/hooks';

export type Platform = 'ios' | 'android' | 'desktop';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  // Chrome feuert das Ereignis früh; deshalb wird dieses Modul in main.tsx vor dem Rendern geladen
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches
  );
}

export function platform(): Platform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  // iPadOS meldet sich als Mac, hat aber Touch
  const iPad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPad) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** iOS-Browser außer Safari (Chrome, Firefox, Edge …): „Zum Home-Bildschirm“ steckt woanders im Menü */
export function iosBrowser(): 'safari' | 'other' {
  return /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent) ? 'other' : 'safari';
}

/** Muss auf diesem Gerät erst die Web-App installiert bzw. geöffnet werden? */
export function needsHomeScreen(): boolean {
  return platform() !== 'desktop' && !isStandalone();
}

export function useInstallPrompt(): { canPrompt: boolean; installed: boolean; prompt: () => Promise<boolean> } {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return {
    canPrompt: deferred !== null,
    installed,
    prompt: async () => {
      if (!deferred) return false;
      const e = deferred;
      deferred = null;
      await e.prompt();
      const choice = await e.userChoice;
      notify();
      return choice.outcome === 'accepted';
    },
  };
}

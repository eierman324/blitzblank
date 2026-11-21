import { useState } from 'preact/hooks';
import type { ToiletDetail } from '../../shared/api';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { navigate } from '../lib/router';
import { Button } from './ui';

/** Admin-Modus: die Werkzeuge aus „Admin → Toiletten“ direkt auf der Toilettenseite */
export function AdminToiletTools({ toilet, onDone }: { toilet: ToiletDetail; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      dialog.toast(done);
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function toggleOpen() {
    if (toilet.isOpen) {
      const note = await dialog.prompt({ title: `${toilet.name} schließen`, label: 'Grund (optional, für alle sichtbar)', initial: '', confirmLabel: 'Schließen' });
      if (note === null) return;
      await run(() => api.admin.updateToilet(toilet.slug, { isOpen: false, statusNote: note || null }), `${toilet.name} geschlossen`);
    } else {
      await run(() => api.admin.updateToilet(toilet.slug, { isOpen: true, statusNote: null }), `${toilet.name} geöffnet`);
    }
  }

  async function rename() {
    const name = await dialog.prompt({ title: 'Toilette umbenennen', label: 'Neuer Name', initial: toilet.name, confirmLabel: 'Umbenennen' });
    if (name && name !== toilet.name) await run(() => api.admin.updateToilet(toilet.slug, { name }), 'Umbenannt');
  }

  async function hide() {
    const ok = await dialog.confirm({
      title: 'Toilette ausblenden?',
      body: 'Sie verschwindet aus der Übersicht und der Auswahl. Einblenden kannst du sie wieder unter Admin → Toiletten.',
      confirmLabel: 'Ausblenden',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.admin.updateToilet(toilet.slug, { active: false });
      dialog.toast('Ausgeblendet');
      navigate('/admin?tab=toiletten');
    } catch (e) {
      await dialog.error(e);
      setBusy(false);
    }
  }

  async function rotate() {
    const ok = await dialog.confirm({
      title: 'QR-Code erneuern?',
      body: 'Der alte QR-Code an der Tür funktioniert danach nicht mehr. Du musst den neuen ausdrucken und aufhängen.',
      confirmLabel: 'Erneuern',
      danger: true,
    });
    if (ok) await run(() => api.admin.rotateQr(toilet.slug), 'Neuer QR-Code erzeugt');
  }

  return (
    <section class="panel admin-tools" aria-label="Toilette verwalten">
      <h2>
        Toilette verwalten <span class="tag tag--hinweis">Admin-Modus</span>
      </h2>
      <div class="row">
        <Button variant="secondary" disabled={busy} onClick={() => void toggleOpen()}>
          {toilet.isOpen ? 'Schließen (Admin)' : 'Öffnen (Admin)'}
        </Button>
        <Button variant="quiet" disabled={busy} onClick={() => void rename()}>
          Umbenennen
        </Button>
        <a class="btn btn--quiet" href={api.admin.qrSvgUrl(toilet.slug)} target="_blank" rel="noopener">
          QR-Code anzeigen
        </a>
        <Button variant="quiet" disabled={busy} onClick={() => void rotate()}>
          QR erneuern
        </Button>
        <Button variant="quiet" disabled={busy} onClick={() => void hide()}>
          Ausblenden
        </Button>
      </div>
    </section>
  );
}

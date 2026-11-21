import type { AdminReport, AiVerdict, ReportStatus } from '../../shared/api';
import { REPORT_KIND_LABELS } from '../../shared/rules';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { relativeTime } from '../lib/format';
import { useState } from 'preact/hooks';
import { Button } from './ui';

/** Meldung mit Admin-Steuerung (Status-Dropdown, Foto freigeben/löschen) – im Admin-Bereich und im Admin-Modus der App */

export function Verdict({ ai }: { ai: AiVerdict | null }) {
  if (!ai) return <p class="muted">Keine KI-Prüfung.</p>;
  return (
    <p class="verdict">
      <span class={`tag tag--${ai.decision === 'akzeptiert' ? 'frei' : ai.decision === 'abgelehnt' ? 'besetzt' : 'hinweis'}`}>KI: {ai.decision}</span> {ai.reason}
    </p>
  );
}

/** Anzeige-Kategorie: „foto“ ist eine unbestätigte Meldung, deren Foto noch freigegeben werden muss */
export type Category = ReportStatus | 'foto';
export const STATUS_LABELS: Record<Category, string> = {
  foto: 'Foto unbestätigt',
  pruefung: 'Unbestätigt',
  offen: 'Bestätigt',
  erledigt: 'Erledigt',
  abgelehnt: 'Abgelehnt',
};
export const STATUS_ORDER: Category[] = ['foto', 'pruefung', 'offen', 'erledigt', 'abgelehnt'];
export const categoryOf = (r: AdminReport): Category => (r.status === 'pruefung' && r.photoState === 'wartet' ? 'foto' : r.status);
const PHOTO_STATE_LABELS: Record<AdminReport['photoState'], string> = {
  keins: 'Ohne Foto',
  wartet: 'Foto wartet auf Freigabe',
  freigegeben: 'Foto freigegeben',
  geloescht: 'Foto gelöscht',
};

export function AdminReportItem({ item, onDone }: { item: AdminReport; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);

  const category = categoryOf(item);

  async function changeStatus(status: Category) {
    if (status === category || status === 'foto') return;
    setBusy(true);
    try {
      // Von „Foto unbestätigt“ nach „Unbestätigt“ heißt: Foto freigeben, die Meldung erscheint
      if (category === 'foto' && status === 'pruefung') await api.admin.releasePhoto(item.photoId!);
      else await api.admin.setReportStatus(item.id, status);
      dialog.toast(`Status: ${STATUS_LABELS[status]}`);
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function photo(action: 'freigeben' | 'loeschen') {
    if (action === 'loeschen') {
      const ok = await dialog.confirm({
        title: 'Foto löschen?',
        body: 'Das Foto wird endgültig gelöscht. Ist die Meldung noch unbestätigt und braucht ein Foto, wird sie mit abgelehnt.',
        confirmLabel: 'Foto löschen',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await (action === 'freigeben' ? api.admin.releasePhoto(item.photoId!) : api.admin.deletePhoto(item.photoId!));
      dialog.toast(action === 'freigeben' ? 'Foto freigegeben' : 'Foto gelöscht');
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  const photoTag = item.photoState === 'wartet' ? 'tag--hinweis' : item.photoState === 'freigegeben' ? 'tag--frei' : 'tag--leit';

  return (
    <article class={`review review--${category}`}>
      {item.photoUrl ? <img class="review__photo" src={item.photoUrl} alt={`Foto: ${REPORT_KIND_LABELS[item.kind]}`} loading="lazy" /> : null}
      <div class="review__body">
        <div class="review__title-row">
          <h3>
            {REPORT_KIND_LABELS[item.kind]}, {item.toilet}
          </h3>
          <label class="review__status">
            <span class="visually-hidden">Status ändern</span>
            <select
              class={`input input--small status-select status-select--${category}`}
              value={category}
              disabled={busy}
              onChange={(e) => void changeStatus(e.currentTarget.value as Category)}
            >
              {STATUS_ORDER.map((s) => (
                // „Foto unbestätigt“ lässt sich nicht wählen, nur verlassen (Foto freigeben oder entscheiden)
                <option key={s} value={s} disabled={s === 'foto' && category !== 'foto'}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p class="muted">
          {relativeTime(item.createdAt)}
          {item.by ? `, von ${item.by}` : ''} · vor Ort {item.votes.yes}× stimmt, {item.votes.no}× stimmt nicht
          {item.points > 0 ? ` · ${item.points} Punkte vergeben` : ''}
        </p>
        <p>
          <span class={`tag ${photoTag}`}>{PHOTO_STATE_LABELS[item.photoState]}</span>
        </p>
        {item.note ? <p>„{item.note}“</p> : null}
        <Verdict ai={item.ai} />
        {item.photoUrl ? (
          <div class="row">
            {item.photoState === 'wartet' ? (
              <Button variant="secondary" disabled={busy} onClick={() => void photo('freigeben')}>
                Foto freigeben
              </Button>
            ) : null}
            <Button variant="danger" disabled={busy} onClick={() => void photo('loeschen')}>
              Foto löschen
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

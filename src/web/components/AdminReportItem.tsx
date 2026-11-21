import { useEffect, useState } from 'preact/hooks';
import type { AdminReport, AiVerdict, ReportStatus } from '../../shared/api';
import { LIMITS, REPORT_KIND_LABELS, REPORT_KINDS, type ReportKind } from '../../shared/rules';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { errorText } from '../lib/errors';
import { relativeTime } from '../lib/format';
import { Button, Loading, Notice } from './ui';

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

export function AdminReportItem({ item, onDone, showToilet = true }: { item: AdminReport; onDone: () => void; showToilet?: boolean }) {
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

  async function edit(body: { kind?: ReportKind; note?: string | null }) {
    setBusy(true);
    try {
      await api.admin.editReport(item.id, body);
      dialog.toast(body.kind ? `Art: ${REPORT_KIND_LABELS[body.kind]}` : 'Notiz gespeichert');
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function editNote() {
    const note = await dialog.prompt({
      title: 'Notiz bearbeiten',
      label: `Notiz (höchstens ${LIMITS.noteMaxLength} Zeichen, leer lassen zum Entfernen)`,
      initial: item.note ?? '',
      confirmLabel: 'Speichern',
    });
    if (note === null || note === (item.note ?? '')) return;
    await edit({ note: note.trim().slice(0, LIMITS.noteMaxLength) || null });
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
          <h3>{showToilet ? `${REPORT_KIND_LABELS[item.kind]}, ${item.toilet}` : REPORT_KIND_LABELS[item.kind]}</h3>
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
        <div class="row review__edit">
          <label>
            <span class="visually-hidden">Art ändern</span>
            <select class="input input--small kind-select" value={item.kind} disabled={busy} onChange={(e) => void edit({ kind: e.currentTarget.value as ReportKind })}>
              {REPORT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {REPORT_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <Button variant="quiet" disabled={busy} onClick={() => void editNote()}>
            {item.note ? 'Notiz bearbeiten' : 'Notiz hinzufügen'}
          </Button>
        </div>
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

/**
 * Liste von Meldungen mit Statusfilter. Im Admin-Bereich für alle Toiletten,
 * im Admin-Modus auf einer Toilettenseite nur für diese Toilette.
 */
export function AdminReportsList({
  toilet,
  round = 0,
  onDone,
  initialFilter,
  title = 'Meldungen',
}: {
  toilet?: string;
  round?: number;
  onDone: () => void;
  initialFilter: Category | 'alle';
  title?: string;
}) {
  const [filter, setFilter] = useState<Category | 'alle'>(initialFilter);
  const [items, setItems] = useState<AdminReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState(0);
  useEffect(() => {
    setItems(null);
    api.admin.reports(filter, toilet).then(
      (r) => (setItems(r.reports), setError(null)),
      (e) => setError(errorText(e)),
    );
  }, [filter, toilet, round, local]);
  const done = () => {
    setLocal((n) => n + 1);
    onDone();
  };
  const order: Record<string, number> = { foto: 0, pruefung: 1, offen: 2, erledigt: 3, abgelehnt: 4 };
  const sorted = (items ?? []).slice().sort((a, b) => (order[categoryOf(a)] ?? 9) - (order[categoryOf(b)] ?? 9));

  return (
    <section class="admin-reports" aria-label={title}>
      <div class="admin-reports__head">
        <h2>
          {title}
          {items ? ` (${items.length}${items.length === 100 ? '+' : ''})` : ''}
        </h2>
        <label class="admin-reports__filter">
          <span class="visually-hidden">Status filtern</span>
          <select class="input input--small" value={filter} onChange={(e) => setFilter(e.currentTarget.value as Category | 'alle')}>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
            <option value="alle">Alle</option>
          </select>
        </label>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!items && !error ? <Loading /> : null}
      {items?.length === 0 ? <p class="empty">Keine Meldungen mit diesem Status.</p> : null}
      {sorted.map((r) => (
        <AdminReportItem key={r.id} item={r} onDone={done} showToilet={!toilet} />
      ))}
    </section>
  );
}

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { ActionResult, AdminReport, ReportView, ToiletDetail } from '../../shared/api';
import { POINTS, REPORT_KIND_LABELS, type VisitRating } from '../../shared/rules';
import { GenderIcon, IconBroom, IconCheck, IconDoor, IconFlag, IconQr } from '../components/icons';
import { CONDITION_TEXT, LockIndicator } from '../components/LockIndicator';
import { PhotoField } from '../components/PhotoField';
import { Button, ButtonLink, Loading, Notice } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { errorText } from '../lib/errors';
import { dateTime, relativeTime } from '../lib/format';
import { Link, navigate, useLocation } from '../lib/router';
import { AdminReportItem, categoryOf } from '../components/AdminReportItem';
import { useAdminMode, useAdminQrKey } from '../lib/adminMode';
import { qrKeyFor, rememberQr } from '../lib/qr';
import { useSession } from '../lib/session';

export function ToiletPage({ slug }: { slug: string }) {
  const { me, config, refresh } = useSession();
  const { query } = useLocation();
  // QR-Schlüssel aus der Adresse merken; nach dem Eintragen verschwindet er aus der URL
  const urlKey = query.get('k');
  if (urlKey) rememberQr(slug, urlKey);
  // Im Admin-Modus gilt man an jeder Toilette als „vor Ort“
  const adminMode = useAdminMode();
  const adminKey = useAdminQrKey(slug);
  const qrKey = urlKey ?? qrKeyFor(slug) ?? adminKey;
  const [toilet, setToilet] = useState<ToiletDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.toilet(slug).then(
      (t) => (setToilet(t), setError(null)),
      (e) => setError(errorText(e)),
    );
  }, [slug]);

  useEffect(() => {
    setToilet(null);
    load();
  }, [load, me?.id]);

  const afterAction = () => {
    load();
    void refresh();
  };

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!toilet) return <Loading />;

  const openReports = toilet.reports.filter((r) => r.status === 'offen' || r.status === 'pruefung');
  const closedReports = toilet.reports.filter((r) => r.status !== 'offen' && r.status !== 'pruefung');

  return (
    <>
      <header class={`sign sign--${toilet.condition}`}>
        <span class="sign__pict">
          <GenderIcon gender={toilet.gender} size={56} />
        </span>
        <div class="sign__text">
          <h1 class="sign__name">{toilet.name}</h1>
          <p class="sign__area">{toilet.area}</p>
          <p class="sign__status">
            {toilet.condition === 'gemeldet' && toilet.openReports === 0 ? 'Offen, wurde gerade als dreckig bewertet' : CONDITION_TEXT[toilet.condition]}
            {!toilet.isOpen && toilet.statusNote ? `: ${toilet.statusNote}` : ''}
            {toilet.lastCleanedAt ? `. Zuletzt geputzt ${relativeTime(toilet.lastCleanedAt)}` : ''}
          </p>
        </div>
        <LockIndicator condition={toilet.condition} large />
      </header>

      <CheckIn slug={slug} qrKey={qrKey} requireQr={config?.requireQr ?? true} loggedIn={Boolean(me)} onDone={afterAction} />

      {/* Probleme meldet nur, wer drin ist (QR-Code innen an der Tür); „geschlossen“ nur von außen */}
      {qrKey ? (
        <section class={`actions${config?.cleaningEnabled ? '' : ' actions--single'}`} aria-label="Aktionen">
          <ButtonLink href={`/melden?t=${slug}`}>
            <IconFlag size={20} /> Problem melden
          </ButtonLink>
          {config?.cleaningEnabled ? (
            <ButtonLink href={`/putzen?t=${slug}`} variant="secondary">
              <IconBroom size={20} /> Saubermachen
            </ButtonLink>
          ) : null}
        </section>
      ) : null}

      {/* Von außen: eine Karte statt vieler einzelner Hinweise */}
      {!qrKey || !toilet.isOpen ? (
        <section class="card-list" aria-label="Was du hier tun kannst">
          {!qrKey ? (
            <div class="card-row">
              <span class="card-row__icon" aria-hidden="true">
                <IconQr size={22} />
              </span>
              <div class="card-row__text">
                <h2 class="card-row__title">Bist du in der Toilette?</h2>
                <p class="card-row__body">
                  Scanne den QR-Code innen an der Tür. Dann kannst du deinen Besuch eintragen (+{POINTS.visit + POINTS.visitRating}) und Probleme wie Dreck,
                  Verstopfung oder fehlendes Papier melden.
                </p>
              </div>
              <ButtonLink href="/scannen" variant="secondary">
                QR-Code scannen
              </ButtonLink>
            </div>
          ) : null}
          <StatusSwitch toilet={toilet} loggedIn={Boolean(me)} viaQr={Boolean(qrKey)} onDone={afterAction} />
        </section>
      ) : null}

      {adminMode ? <AdminReports slug={slug} onDone={afterAction} /> : null}

      <section class="block" aria-labelledby="meldungen" hidden={adminMode}>
        <h2 id="meldungen">Offene Meldungen</h2>
        {openReports.length === 0 ? (
          <p class="empty">Gerade ist hier nichts gemeldet.</p>
        ) : (
          <ul class="reports">
            {openReports.map((r) => (
              <ReportItem key={r.id} report={r} loggedIn={Boolean(me)} qrKey={qrKey} onDone={afterAction} />
            ))}
          </ul>
        )}
        {!qrKey && openReports.some((r) => r.status === 'pruefung' && !r.mine) ? (
          <p class="hint-line">
            <IconQr size={18} /> Ob eine unbestätigte Meldung stimmt, kannst du vor Ort sagen: QR-Code innen an der Tür scannen.
          </p>
        ) : null}
        {me === null && openReports.length > 0 ? <p class="muted">Fotos und Notizen siehst du, wenn du angemeldet bist.</p> : null}
      </section>

      {toilet.cleanings.length > 0 ? (
        <section class="block" aria-labelledby="reinigungen">
          <h2 id="reinigungen">Reinigungen</h2>
          <ul class="cleanings">
            {toilet.cleanings.map((c) => (
              <li key={c.id} class="cleaning">
                {c.beforeUrl && c.afterUrl ? (
                  <div class="before-after">
                    <img src={c.beforeUrl} alt="Vorher" loading="lazy" />
                    <img src={c.afterUrl} alt="Nachher" loading="lazy" />
                  </div>
                ) : null}
                <p>
                  {c.status === 'bestaetigt' ? `Geputzt${c.by ? ` von ${c.by}` : ''}` : c.status === 'pruefung' ? 'Deine Reinigung wird geprüft' : 'Nicht anerkannt'}{' '}
                  <span class="muted">{relativeTime(c.createdAt)}</span>
                  {c.points > 0 ? <span class="tag tag--frei">+{c.points}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {closedReports.length > 0 ? (
        <details class="block">
          <summary>Erledigte Meldungen ({closedReports.length})</summary>
          <ul class="reports reports--closed">
            {closedReports.map((r) => (
              <li key={r.id} class="report">
                <span class="report__kind">{REPORT_KIND_LABELS[r.kind]}</span>{' '}
                <span class="muted">{r.status === 'abgelehnt' ? 'nicht anerkannt' : `erledigt ${relativeTime(r.resolvedAt)}`}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {toilet.statusHistory.length > 0 ? (
        <details class="block">
          <summary>Verlauf geöffnet/geschlossen</summary>
          <ul class="history">
            {toilet.statusHistory.map((e, i) => (
              <li key={i}>
                <strong>{e.isOpen ? 'Geöffnet' : 'Geschlossen'}</strong> {dateTime(e.createdAt)}
                {e.source === 'admin' ? ' (Admin)' : ''}
                {e.note ? `: ${e.note}` : ''}
                {e.photoUrl ? (
                  <a href={e.photoUrl} target="_blank" rel="noopener" class="history__photo">
                    Foto
                  </a>
                ) : e.photoPending ? (
                  <span class="muted"> (Foto wird geprüft)</span>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function CheckIn({ slug, qrKey, requireQr, loggedIn, onDone }: { slug: string; qrKey: string | null; requireQr: boolean; loggedIn: boolean; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState<VisitRating | 'none' | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);
  const { path } = useLocation();

  // Zuerst: nach dem Eintragen verschwindet der QR-Schlüssel aus der URL
  if (checkedIn) {
    return (
      <p class="checked-in">
        <IconCheck size={20} /> Besuch eingetragen
      </p>
    );
  }

  // Ohne QR-Code erklärt die Karte unten, wie es geht
  const canCheckIn = !requireQr || Boolean(qrKey);
  if (!canCheckIn) return null;
  if (!loggedIn) {
    return (
      <section class="checkin">
        <h2>Warst du gerade hier?</h2>
        <p>
          <Link href={`/anmelden?weiter=${encodeURIComponent(`${path}${qrKey ? `?k=${qrKey}` : ''}`)}`}>Melde dich an</Link>, um deinen Besuch einzutragen.
        </p>
      </section>
    );
  }

  async function send(rating: VisitRating | null) {
    setBusy(rating ?? 'none');
    try {
      const r = await api.visit({ toilet: slug, key: qrKey ?? undefined, rating: rating ?? undefined });
      setCheckedIn(true);
      // Schlüssel nicht in der Adresszeile stehen lassen (Screenshots, Teilen)
      navigate(`/t/${slug}`, { replace: true });
      onDone();
      await dialog.result(
        r,
        rating === 'dreckig'
          ? [
              { id: 'melden', label: 'Problem melden', variant: 'primary', href: `/melden?t=${slug}` },
              { id: 'ok', label: 'Später', variant: 'quiet' },
            ]
          : undefined,
      );
    } catch (e) {
      await dialog.error(e, 'Besuch nicht eingetragen');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section class="checkin" aria-labelledby="checkin-title">
      <h2 id="checkin-title">Wie war's?</h2>
      <p>Trag deinen Besuch ein und sag kurz, in welchem Zustand die Toilette ist.</p>
      <div class="rating">
        <Button variant="secondary" busy={busy === 'sauber'} disabled={busy !== null} onClick={() => void send('sauber')}>
          Sauber
        </Button>
        <Button variant="secondary" busy={busy === 'ok'} disabled={busy !== null} onClick={() => void send('ok')}>
          Geht so
        </Button>
        <Button variant="secondary" busy={busy === 'dreckig'} disabled={busy !== null} onClick={() => void send('dreckig')}>
          Dreckig
        </Button>
      </div>
      <Button variant="quiet" busy={busy === 'none'} disabled={busy !== null} onClick={() => void send(null)}>
        Nur eintragen
      </Button>
    </section>
  );
}

function StatusSwitch({ toilet, loggedIn, viaQr, onDone }: { toilet: ToiletDetail; loggedIn: boolean; viaQr: boolean; onDone: () => void }) {
  const dialog = useDialog();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loggedIn) return null;
  // Wer per QR-Code drin ist, kann sie nicht als geschlossen melden (der Code hängt innen)
  if (viaQr && toilet.isOpen) return null;

  const target = !toilet.isOpen;
  if (!open) {
    return (
      <div class="card-row">
        <span class="card-row__icon" aria-hidden="true">
          <IconDoor size={22} />
        </span>
        <div class="card-row__text">
          <h2 class="card-row__title">{toilet.isOpen ? 'Abgeschlossen oder gesperrt?' : 'Wieder offen?'}</h2>
          <p class="card-row__body">{toilet.isOpen ? 'Sag allen Bescheid, dann muss niemand umsonst hingehen.' : 'Wenn du siehst, dass man wieder reinkann.'}</p>
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {toilet.isOpen ? 'Als geschlossen melden' : 'Als offen melden'}
        </Button>
      </div>
    );
  }

  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.setStatus(toilet.slug, { isOpen: target, note: note.trim() || undefined, photoId: photoId ?? undefined });
      setOpen(false);
      setNote('');
      setPhotoId(null);
      onDone();
      await dialog.result(r);
    } catch (err) {
      await dialog.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form class="card-row card-row--form" onSubmit={(e) => void submit(e)}>
      <h2 class="card-row__title">{target ? 'Wieder geöffnet melden' : 'Schließung melden'}</h2>
      {!target ? (
        <>
          <label class="field__label" for="status-note">
            Was ist los? (optional)
          </label>
          <input id="status-note" class="input" maxLength={280} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="z. B. abgeschlossen, Schild an der Tür" />
          <PhotoField label="Foto (optional)" hint="z. B. vom Schild an der Tür" onChange={setPhotoId} />
        </>
      ) : null}
      <div class="row">
        <Button type="submit" busy={busy}>
          {target ? `Als geöffnet melden (+${POINTS.reopen})` : `Als geschlossen melden (+${POINTS.closure})`}
        </Button>
        <Button variant="quiet" onClick={() => setOpen(false)} disabled={busy}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}

/** Admin-Modus: alle offenen Meldungen dieser Toilette (auch unbestätigte, auch mit wartendem Foto) mit Admin-Steuerung */
function AdminReports({ slug, onDone }: { slug: string; onDone: () => void }) {
  const [items, setItems] = useState<AdminReport[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    api.admin.reports('alle', slug).then(
      (r) => setItems(r.reports.filter((x) => x.status === 'pruefung' || x.status === 'offen')),
      () => setItems([]),
    );
  }, [slug, round]);
  const done = () => {
    setRound((n) => n + 1);
    onDone();
  };
  const order: Record<string, number> = { foto: 0, pruefung: 1, offen: 2 };
  const sorted = (items ?? []).slice().sort((a, b) => (order[categoryOf(a)] ?? 9) - (order[categoryOf(b)] ?? 9));
  return (
    <section class="block" aria-labelledby="admin-meldungen">
      <h2 id="admin-meldungen">
        Offene Meldungen <span class="tag tag--leit">Admin-Modus</span>
      </h2>
      {items === null ? <Loading /> : null}
      {items?.length === 0 ? <p class="empty">Gerade ist hier nichts gemeldet.</p> : null}
      {sorted.map((r) => (
        <AdminReportItem key={r.id} item={r} onDone={done} />
      ))}
    </section>
  );
}

function ReportItem({ report, loggedIn, qrKey, onDone }: { report: ReportView; loggedIn: boolean; qrKey: string | null; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState<'stimmt' | 'stimmt_nicht' | 'erledigt' | null>(null);
  const unconfirmed = report.status === 'pruefung';

  async function vote(v: 'stimmt' | 'stimmt_nicht') {
    setBusy(v);
    try {
      const r = await api.voteReport(report.id, { vote: v, key: qrKey ?? undefined });
      onDone();
      dialog.toast(r.points > 0 ? `${r.message} +${r.points} ${r.points === 1 ? 'Punkt' : 'Punkte'}` : r.message);
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(null);
    }
  }

  async function withdraw() {
    const ok = await dialog.confirm({
      title: 'Als erledigt markieren?',
      body: `„${REPORT_KIND_LABELS[report.kind]}“ verschwindet dann aus den offenen Meldungen.`,
      confirmLabel: 'Ist erledigt',
    });
    if (!ok) return;
    setBusy('erledigt');
    try {
      await api.withdrawReport(report.id);
      onDone();
      dialog.toast('Meldung als erledigt markiert');
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(null);
    }
  }

  const voteText =
    report.votes.yes + report.votes.no === 0
      ? 'Noch niemand vor Ort hat abgestimmt'
      : `Vor Ort: ${report.votes.yes}× stimmt${report.votes.no ? `, ${report.votes.no}× stimmt nicht` : ''}`;

  return (
    <li class={`report report--${report.status}`}>
      {report.photoUrl ? (
        <a href={report.photoUrl} target="_blank" rel="noopener" class="report__photo">
          <img src={report.photoUrl} alt={`Foto: ${REPORT_KIND_LABELS[report.kind]}`} loading="lazy" />
        </a>
      ) : report.photoPending ? (
        <span class="report__photo report__photo--pending">Foto wird geprüft</span>
      ) : null}
      <div class="report__body">
        <p>
          <span class="report__kind">{REPORT_KIND_LABELS[report.kind]}</span> <span class="muted">{relativeTime(report.createdAt)}</span>
          {report.waitingForPhoto ? (
            <span class="tag tag--leit">erscheint nach Foto-Freigabe</span>
          ) : unconfirmed ? (
            <span class="tag tag--hinweis">unbestätigt</span>
          ) : null}
          {report.photoUrl && report.photoPending ? <span class="tag tag--leit">Foto nur für dich sichtbar</span> : null}
        </p>
        {report.note ? <p class="report__note">„{report.note}“</p> : null}
        {report.waitingForPhoto ? (
          <p class="muted">Nur du{report.mine ? '' : ' und die Admins'} siehst diese Meldung, bis das Foto freigegeben ist.</p>
        ) : unconfirmed ? (
          <p class="muted">
            {voteText}
            {report.mine ? ', deine Meldung' : ''}
          </p>
        ) : report.mine ? (
          <p class="muted">Deine Meldung</p>
        ) : null}
        {loggedIn ? (
          <div class="row">
            {unconfirmed && !report.waitingForPhoto && !report.mine && report.myVote === null && qrKey ? (
              <>
                <Button variant="secondary" busy={busy === 'stimmt'} disabled={busy !== null} onClick={() => void vote('stimmt')}>
                  Stimmt (+{POINTS.confirm})
                </Button>
                <Button variant="quiet" busy={busy === 'stimmt_nicht'} disabled={busy !== null} onClick={() => void vote('stimmt_nicht')}>
                  Stimmt nicht
                </Button>
              </>
            ) : null}
            {report.myVote ? (
              <span class={`tag ${report.myVote === 'stimmt' ? 'tag--frei' : 'tag--besetzt'}`}>
                Du: {report.myVote === 'stimmt' ? 'stimmt' : 'stimmt nicht'}
              </span>
            ) : null}
            {report.mine ? (
              <Button variant="quiet" busy={busy === 'erledigt'} disabled={busy !== null} onClick={() => void withdraw()}>
                Ist erledigt
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export type { ActionResult };

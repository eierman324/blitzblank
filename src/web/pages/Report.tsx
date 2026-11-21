import { useEffect, useState } from 'preact/hooks';
import type { ToiletSummary } from '../../shared/api';
import { LIMITS, PHOTO_REQUIRED_KINDS, POINTS, REPORT_KIND_HINTS, REPORT_KIND_LABELS, REPORT_KINDS, reportPoints, type ReportKind } from '../../shared/rules';
import { GenderIcon, IconQr } from '../components/icons';
import { LoginRequired } from '../components/Layout';
import { PhotoField } from '../components/PhotoField';
import { ToiletSelect } from '../components/ToiletSelect';
import { Button, Field, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { ApiFailure } from '../lib/errors';
import { useAdminQrKey } from '../lib/adminMode';
import { qrKeyFor, rememberQr } from '../lib/qr';
import { navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

/**
 * Zwei Wege zu melden:
 * - Ohne QR-Code (von der Startseite): nur „geschlossen“. Das sieht man von außen, und der
 *   QR-Code hängt innen an der Tür, an eine abgeschlossene Toilette kommt man also nicht ran.
 * - Mit QR-Code (man ist drin): alle anderen Probleme, aber nicht „geschlossen“.
 */
export function ReportPage() {
  const { me } = useSession();
  const { query } = useLocation();
  const slug = query.get('t') ?? '';
  const urlKey = query.get('k');
  if (slug && urlKey) rememberQr(slug, urlKey);
  const adminKey = useAdminQrKey(slug);
  const key = (slug ? qrKeyFor(slug) : null) ?? adminKey;

  useEffect(() => {
    // Schlüssel nicht in der Adresszeile stehen lassen
    if (slug && urlKey) navigate(`/melden?t=${encodeURIComponent(slug)}`, { replace: true });
  }, [slug, urlKey]);

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginRequired what="etwas zu melden" />;
  return key ? <ProblemForm slug={slug} qrKey={key} /> : <ClosureForm initial={slug} />;
}

/** Zeichenzähler erst kurz vor der Grenze, sonst ist er nur Rauschen */
function charsLeft(text: string): string | undefined {
  const left = LIMITS.noteMaxLength - text.length;
  return left <= 40 ? `Noch ${left} Zeichen.` : undefined;
}

/* ---------- Ohne QR-Code: Schließung melden ---------- */

function ClosureForm({ initial }: { initial: string }) {
  const { refresh } = useSession();
  const dialog = useDialog();
  const [toilet, setToilet] = useState(initial);
  const [note, setNote] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);

  async function submit(e: Event) {
    e.preventDefault();
    if (!toilet) return;
    setBusy(true);
    try {
      const r = await api.setStatus(toilet, { isOpen: false, note: note.trim() || undefined, photoId: photoId ?? undefined });
      const done = toilet;
      void refresh();
      setToilet('');
      setNote('');
      setPhotoId(null);
      setFormKey((k) => k + 1);
      await dialog.result(r, [
        { id: 'toilette', label: 'Zur Toilette', variant: 'primary', href: `/t/${done}` },
        { id: 'ok', label: 'OK', variant: 'secondary' },
      ]);
    } catch (err) {
      await dialog.error(err, 'Nicht gemeldet');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle sub="Abgeschlossen, gesperrt oder Schild an der Tür? Melde es hier, dann sehen alle sofort, wo sie nicht hinmüssen.">
        Geschlossene Toilette melden
      </PageTitle>
      <form key={formKey} class="form" onSubmit={(e) => void submit(e)}>
        <ToiletSelect id="toilet" label="Welche Toilette ist geschlossen?" value={toilet} onChange={setToilet} isDisabled={(t: ToiletSummary) => !t.isOpen} />

        <Field label="Was ist los? (optional)" id="note" hint={charsLeft(note)}>
          <input id="note" class="input" maxLength={LIMITS.noteMaxLength} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="z. B. abgeschlossen, Schild an der Tür" />
        </Field>
        <PhotoField label="Foto (optional)" hint="z. B. vom Schild an der Tür. Keine Personen." onChange={setPhotoId} />

        <div class="row">
          <Button type="submit" busy={busy} disabled={!toilet}>
            Als geschlossen melden (+{POINTS.closure})
          </Button>
        </div>
      </form>

      <aside class="panel qr-hint">
        <h2>
          <IconQr size={20} /> Etwas anderes kaputt oder dreckig?
        </h2>
        <p>
          Das meldest du direkt in der Toilette: Scanne den QR-Code innen an der Tür. So landen nur Meldungen von Leuten, die wirklich da waren, in der App.
        </p>
      </aside>
    </>
  );
}

/* ---------- Mit QR-Code: Problem melden ---------- */

function ProblemForm({ slug, qrKey }: { slug: string; qrKey: string }) {
  const { config, refresh } = useSession();
  const dialog = useDialog();
  const [info, setInfo] = useState<ToiletSummary | null>(null);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  /** Zum Zurücksetzen des Formulars (inkl. Fotofeld) nach dem Senden */
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    api.toilets().then((r) => setInfo(r.toilets.find((t) => t.slug === slug) ?? null), () => setInfo(null));
  }, [slug]);

  const needsPhoto = kind !== null && PHOTO_REQUIRED_KINDS.includes(kind);
  const ready = kind && (!needsPhoto || photoId);

  function resetForm() {
    setKind(null);
    setPhotoId(null);
    setNote('');
    setFormKey((k) => k + 1);
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (!ready || !kind) return;
    setBusy(true);
    try {
      const r = await api.report({ toilet: slug, kind, key: qrKey, note: note.trim() || undefined, photoId: photoId ?? undefined });
      void refresh();
      resetForm();
      await dialog.result(r, [
        { id: 'toilette', label: 'Zur Toilette', variant: 'primary', href: `/t/${slug}` },
        { id: 'weiter', label: 'Noch etwas melden', variant: 'secondary' },
      ]);
    } catch (err) {
      if (err instanceof ApiFailure && err.code === 'duplicate_report') {
        await dialog.show({
          tone: 'warn',
          title: 'Schon gemeldet',
          body: 'Genau das wurde hier gerade schon gemeldet. Bestätige die bestehende Meldung, dann bekommst du auch einen Punkt.',
          actions: [
            { id: 'zur', label: 'Zur Meldung', variant: 'primary', href: `/t/${slug}` },
            { id: 'ok', label: 'Schließen', variant: 'quiet' },
          ],
        });
      } else {
        await dialog.error(err, 'Meldung nicht gesendet');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle
        sub={
          config?.aiEnabled
            ? 'Mit Foto prüft Blitzblank deine Meldung automatisch. Danach sehen alle, was los ist.'
            : 'Mitschüler oder Admins bestätigen deine Meldung. Danach sehen alle, was los ist.'
        }
      >
        Problem melden
      </PageTitle>
      <form key={formKey} class="form" onSubmit={(e) => void submit(e)}>
        <div class="here">
          <span class="here__pict" aria-hidden="true">
            {info ? <GenderIcon gender={info.gender} size={26} /> : null}
          </span>
          <span class="here__text">
            <span class="here__label">Du bist hier (QR-Code)</span>
            <strong class="here__name">{info?.name ?? slug}</strong>
          </span>
        </div>

        <fieldset>
          <legend class="field__label legend">Was ist los?</legend>
          <div class="kinds">
            {REPORT_KINDS.map((k) => (
              <label key={k} class={`kind${kind === k ? ' kind--selected' : ''}`}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} class="visually-hidden" />
                <span class="kind__label">{REPORT_KIND_LABELS[k]}</span>
                <span class="kind__hint">{REPORT_KIND_HINTS[k]}</span>
                <span class="kind__points">+{reportPoints(k)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {kind ? (
          <PhotoField
            label={needsPhoto ? 'Foto' : 'Foto (optional)'}
            hint="Nur den Raum fotografieren, keine Personen."
            onChange={setPhotoId}
          />
        ) : null}

        <Field label="Notiz (optional)" id="note" hint={charsLeft(note) ?? 'Keine Namen von Mitschülern.'}>
          <textarea id="note" class="input" rows={2} maxLength={LIMITS.noteMaxLength} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="z. B. hinterste Kabine" />
        </Field>

        {needsPhoto && !photoId ? <p class="hint-line">Für „{REPORT_KIND_LABELS[kind!]}“ brauchen wir ein Foto.</p> : null}
        <div class="row">
          <Button type="submit" busy={busy} disabled={!ready}>
            Meldung senden
          </Button>
          <Button variant="quiet" onClick={() => navigate(`/t/${slug}`)}>
            Abbrechen
          </Button>
        </div>
      </form>
    </>
  );
}

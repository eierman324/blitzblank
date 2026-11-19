import { useState } from 'preact/hooks';
import type { ActionResult } from '../../shared/api';
import { LIMITS, PHOTO_REQUIRED_KINDS, REPORT_KIND_HINTS, REPORT_KIND_LABELS, REPORT_KINDS, reportPoints, type ReportKind } from '../../shared/rules';
import { LoginRequired } from '../components/Layout';
import { PhotoField } from '../components/PhotoField';
import { ToiletSelect } from '../components/ToiletSelect';
import { Button, ButtonLink, Field, Loading, Notice, PageTitle, ResultPanel } from '../components/ui';
import { api } from '../lib/api';
import { ApiFailure, errorText } from '../lib/errors';
import { Link, navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

export function ReportPage() {
  const { me, config, refresh } = useSession();
  const { query } = useLocation();
  const [toilet, setToilet] = useState(query.get('t') ?? '');
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; duplicate?: boolean } | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginRequired what="ein Problem zu melden" />;

  const needsPhoto = kind !== null && PHOTO_REQUIRED_KINDS.includes(kind);
  const ready = toilet && kind && (!needsPhoto || photoId);

  async function submit(e: Event) {
    e.preventDefault();
    if (!ready || !kind) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.report({ toilet, kind, note: note.trim() || undefined, photoId: photoId ?? undefined }));
      void refresh();
    } catch (err) {
      setError({ text: errorText(err), duplicate: err instanceof ApiFailure && err.code === 'duplicate_report' });
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <>
        <PageTitle>Meldung gesendet</PageTitle>
        <ResultPanel result={result}>
          <ButtonLink href={`/t/${toilet}`}>Zur Toilette</ButtonLink>
          <Button
            variant="quiet"
            onClick={() => {
              setResult(null);
              setKind(null);
              setPhotoId(null);
              setNote('');
            }}
          >
            Noch etwas melden
          </Button>
        </ResultPanel>
      </>
    );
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
      <form class="form" onSubmit={(e) => void submit(e)}>
        <Field label="Welche Toilette?" id="toilet">
          <ToiletSelect id="toilet" value={toilet} onChange={setToilet} />
        </Field>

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

        <Field label="Notiz (optional)" id="note" hint={`${note.length}/${LIMITS.noteMaxLength} Zeichen. Keine Namen von Mitschülern.`}>
          <textarea id="note" class="input" rows={2} maxLength={LIMITS.noteMaxLength} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="z. B. hinterste Kabine" />
        </Field>

        {error ? (
          <Notice tone={error.duplicate ? 'warn' : 'error'}>
            {error.text} {error.duplicate ? <Link href={`/t/${toilet}`}>Zur Meldung</Link> : null}
          </Notice>
        ) : null}

        <div class="row">
          <Button type="submit" busy={busy} disabled={!ready}>
            Meldung senden
          </Button>
          <Button variant="quiet" onClick={() => navigate(toilet ? `/t/${toilet}` : '/')}>
            Abbrechen
          </Button>
        </div>
        {needsPhoto && !photoId ? <p class="muted">Für „{REPORT_KIND_LABELS[kind!]}“ brauchen wir ein Foto.</p> : null}
      </form>
    </>
  );
}

import { useState } from 'preact/hooks';
import { LIMITS, PHOTO_REQUIRED_KINDS, REPORT_KIND_HINTS, REPORT_KIND_LABELS, REPORT_KINDS, reportPoints, type ReportKind } from '../../shared/rules';
import { LoginRequired } from '../components/Layout';
import { PhotoField } from '../components/PhotoField';
import { ToiletSelect } from '../components/ToiletSelect';
import { Button, Field, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { ApiFailure } from '../lib/errors';
import { navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

export function ReportPage() {
  const { me, config, refresh } = useSession();
  const { query } = useLocation();
  const [toilet, setToilet] = useState(query.get('t') ?? '');
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  /** Zum Zurücksetzen des Formulars (inkl. Fotofeld) nach dem Senden */
  const [formKey, setFormKey] = useState(0);
  const dialog = useDialog();

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginRequired what="ein Problem zu melden" />;

  const needsPhoto = kind !== null && PHOTO_REQUIRED_KINDS.includes(kind);
  const ready = toilet && kind && (!needsPhoto || photoId);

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
      const r = await api.report({ toilet, kind, note: note.trim() || undefined, photoId: photoId ?? undefined });
      void refresh();
      resetForm();
      await dialog.result(r, [
        { id: 'toilette', label: 'Zur Toilette', variant: 'primary', href: `/t/${toilet}` },
        { id: 'weiter', label: 'Noch etwas melden', variant: 'secondary' },
      ]);
    } catch (err) {
      if (err instanceof ApiFailure && err.code === 'duplicate_report') {
        await dialog.show({
          tone: 'warn',
          title: 'Schon gemeldet',
          body: 'Genau das wurde hier gerade schon gemeldet. Bestätige die bestehende Meldung, dann bekommst du auch einen Punkt.',
          actions: [
            { id: 'zur', label: 'Zur Meldung', variant: 'primary', href: `/t/${toilet}` },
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

        {needsPhoto && !photoId ? <p class="hint-line">Für „{REPORT_KIND_LABELS[kind!]}“ brauchen wir ein Foto.</p> : null}
        <div class="row">
          <Button type="submit" busy={busy} disabled={!ready}>
            Meldung senden
          </Button>
          <Button variant="quiet" onClick={() => navigate(toilet ? `/t/${toilet}` : '/')}>
            Abbrechen
          </Button>
        </div>
      </form>
    </>
  );
}

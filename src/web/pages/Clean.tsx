import { useEffect, useState } from 'preact/hooks';
import type { ReportView } from '../../shared/api';
import { CLEANABLE_KINDS, LIMITS, POINTS, REPORT_KIND_LABELS } from '../../shared/rules';
import { IconShield } from '../components/icons';
import { LoginRequired } from '../components/Layout';
import { PhotoField } from '../components/PhotoField';
import { ToiletSelect } from '../components/ToiletSelect';
import { Button, ButtonLink, Field, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { relativeTime } from '../lib/format';
import { useLocation } from '../lib/router';
import { useSession } from '../lib/session';

export function CleanPage() {
  const { me, config, refresh } = useSession();
  const { query } = useLocation();
  const [toilet, setToilet] = useState(query.get('t') ?? '');
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportView[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const dialog = useDialog();

  useEffect(() => {
    setReports([]);
    setSelected(new Set());
    if (!toilet || !me) return;
    api.toilet(toilet).then(
      (t) => setReports(t.reports.filter((r) => (r.status === 'offen' || r.status === 'pruefung') && CLEANABLE_KINDS.includes(r.kind))),
      () => setReports([]),
    );
  }, [toilet, me?.id]);

  if (me === undefined || config === null) return <Loading />;
  if (!config.cleaningEnabled) {
    return (
      <>
        <PageTitle sub="Saubermachen mit Vorher- und Nachher-Foto kommt vielleicht später. Bis dahin hilft am meisten, Probleme zu melden.">
          Saubermachen ist noch nicht freigeschaltet
        </PageTitle>
        <ButtonLink href="/melden">Problem melden</ButtonLink>
      </>
    );
  }
  if (me === null) return <LoginRequired what="eine Reinigung einzutragen" />;

  async function submit(e: Event) {
    e.preventDefault();
    if (!toilet || !beforeId || !afterId) return;
    setBusy(true);
    try {
      const r = await api.cleaning({ toilet, beforePhotoId: beforeId, afterPhotoId: afterId, note: note.trim() || undefined, reportIds: [...selected] });
      void refresh();
      setBeforeId(null);
      setAfterId(null);
      setNote('');
      setSelected(new Set());
      setFormKey((k) => k + 1);
      await dialog.result(r, [{ id: 'toilette', label: 'Zur Toilette', variant: 'primary', href: `/t/${toilet}` }]);
    } catch (err) {
      await dialog.error(err, 'Reinigung nicht eingereicht');
    } finally {
      setBusy(false);
    }
  }

  const maxPoints = POINTS.cleaningBase + POINTS.cleaningBonusMax;

  return (
    <>
      <PageTitle sub={`Mach ein Foto vorher und eins nachher. Je sichtbarer der Unterschied, desto mehr Punkte (${POINTS.cleaningBase} bis ${maxPoints}).`}>
        Saubermachen
      </PageTitle>

      <aside class="safety">
        <IconShield size={28} />
        <div>
          <h2>Erst kurz lesen</h2>
          <ul>
            <li>Nur mit Handschuhen und nur, was du dir zutraust: Papier aufheben, Wasser aufwischen, Schmierereien abwischen.</li>
            <li>Kot, Erbrochenes, Blut, Scherben oder Verstopfungen machst du nicht selbst weg. Sag dem Hausmeister oder Sekretariat Bescheid und melde es hier.</li>
            <li>Keine Personen fotografieren, auch nicht im Spiegel.</li>
          </ul>
        </div>
      </aside>

      <form key={formKey} class="form" onSubmit={(e) => void submit(e)}>
        <Field label="Welche Toilette?" id="toilet">
          <ToiletSelect id="toilet" value={toilet} onChange={setToilet} />
        </Field>

        <ol class="steps">
          <li class={`step${beforeId ? ' step--done' : ''}`}>
            <h2 class="step__title">Vorher</h2>
            <p class="step__text">Fotografiere die Stelle, bevor du anfängst. Das Foto wird sofort hochgeladen, die Zeit läuft mit.</p>
            <PhotoField label="Vorher-Foto" onChange={setBeforeId} disabled={!toilet} />
          </li>
          <li class={`step${afterId ? ' step--done' : ''}${beforeId ? '' : ' step--locked'}`}>
            <h2 class="step__title">Nachher</h2>
            <p class="step__text">Wenn du fertig bist: gleiche Stelle, möglichst gleiche Perspektive.</p>
            <PhotoField label="Nachher-Foto" onChange={setAfterId} disabled={!beforeId} />
          </li>
        </ol>

        {reports.length > 0 ? (
          <fieldset class="checklist">
            <legend class="field__label">Welche Meldungen hast du damit erledigt?</legend>
            {reports.map((r) => (
              <label key={r.id} class="check">
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.currentTarget.checked) next.add(r.id);
                    else next.delete(r.id);
                    setSelected(next);
                  }}
                />
                <span>
                  {REPORT_KIND_LABELS[r.kind]} <span class="muted">{relativeTime(r.createdAt)}</span>
                  {r.note ? <span class="muted"> „{r.note}“</span> : null}
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}

        <Field label="Notiz (optional)" id="note">
          <textarea id="note" class="input" rows={2} maxLength={LIMITS.noteMaxLength} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="Was hast du gemacht?" />
        </Field>

        <p class="muted">
          Bis zu {LIMITS.cleaningsPerDay} Reinigungen pro Tag. Zwischen den Fotos müssen mindestens {LIMITS.cleaningMinMinutes} Minute und höchstens{' '}
          {LIMITS.cleaningMaxMinutes / 60} Stunden liegen.
        </p>
        <Button type="submit" busy={busy} disabled={!toilet || !beforeId || !afterId}>
          Reinigung einreichen
        </Button>
      </form>
    </>
  );
}

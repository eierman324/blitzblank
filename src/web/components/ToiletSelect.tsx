import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ToiletSummary } from '../../shared/api';
import { api } from '../lib/api';
import { buildToiletTree, toiletPath, type TreePlace } from '../lib/toiletTree';
import { GenderIcon } from './icons';

/**
 * Auswahl der Toilette als Übersichtsraster: Zeilen sind die Orte (nach Gebäude gruppiert),
 * Spalten Jungs und Mädchen. Jede Zelle zeigt gleich den Zustand, alles ist auf einen Blick sichtbar.
 * Darunter liegen echte Radio-Buttons, damit Tastatur, Screenreader und `required` funktionieren.
 */
export function ToiletSelect({
  value,
  onChange,
  id,
  label = 'Welche Toilette?',
  isDisabled,
}: {
  value: string;
  onChange: (slug: string) => void;
  id: string;
  label?: string;
  /** Felder, die man sehen, aber nicht auswählen kann (z. B. schon geschlossene) */
  isDisabled?: (t: ToiletSummary) => boolean;
}) {
  const [toilets, setToilets] = useState<ToiletSummary[] | null>(null);
  useEffect(() => {
    api.toilets().then((r) => setToilets(r.toilets), () => setToilets([]));
  }, []);

  const tree = useMemo(() => buildToiletTree(toilets ?? []), [toilets]);
  const path = toilets && value ? toiletPath(toilets, value) : null;
  let first = true;

  function cell(t: ToiletSummary | undefined, fullName: string, wide = false) {
    if (!t) return <span class="pick__cell pick__cell--none" aria-hidden="true" />;
    const disabled = isDisabled?.(t) ?? false;
    const isFirst = first && !disabled;
    if (isFirst) first = false;
    const state = !t.isOpen ? 'geschlossen' : t.condition;
    const text = state === 'geschlossen' ? 'Geschlossen' : state === 'gut' ? 'Offen' : state === 'kritisch' ? 'Kritisch' : 'Gemeldet';
    const selected = t.slug === value;
    return (
      <label key={t.slug} class={`pick__cell pick__cell--${state}${selected ? ' pick__cell--selected' : ''}${wide ? ' pick__cell--wide' : ''}${disabled ? ' pick__cell--disabled' : ''}`}>
        <input
          type="radio"
          name={id}
          id={isFirst ? id : undefined}
          value={t.slug}
          checked={selected}
          disabled={disabled}
          onChange={() => onChange(t.slug)}
          required={isFirst}
          class="visually-hidden"
        />
        <span class="visually-hidden">{fullName}, </span>
        {wide ? (
          <span class="pick__wide-icon" aria-hidden="true">
            <GenderIcon gender={t.gender} size={18} />
          </span>
        ) : null}
        <span class="pick__dot" aria-hidden="true" />
        <span class="pick__state">{text}</span>
        {selected ? (
          <svg class="pick__check" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        ) : null}
      </label>
    );
  }

  function row(building: string, place: TreePlace, rowLabel: string, isBuildingRow: boolean) {
    const jungs = place.toilets.find((t) => t.gender === 'jungs');
    const maedchen = place.toilets.find((t) => t.gender === 'maedchen');
    const others = place.toilets.filter((t) => t.gender === 'alle');
    const prefix = isBuildingRow ? rowLabel : `${building} ${rowLabel}`;
    return (
      <div key={place.key} class={`pick__row${isBuildingRow ? ' pick__row--building' : ''}`} role="group" aria-label={prefix}>
        <span class="pick__place">{rowLabel}</span>
        {jungs || maedchen ? (
          <>
            {cell(jungs, `${prefix} Jungs`)}
            {cell(maedchen, `${prefix} Mädchen`)}
          </>
        ) : null}
        {others.map((t) => cell(t, `${prefix} ${t.name}`, true))}
      </div>
    );
  }

  return (
    <fieldset class="field pick">
      <legend class="field__label legend">{label}</legend>
      {toilets === null ? (
        <p class="muted">Lädt …</p>
      ) : toilets.length === 0 ? (
        <p class="muted">Keine Toiletten gefunden.</p>
      ) : (
        <div class="pick__grid">
          <div class="pick__head" aria-hidden="true">
            <span />
            <span class="pick__col">
              <GenderIcon gender="jungs" size={20} /> Jungs
            </span>
            <span class="pick__col">
              <GenderIcon gender="maedchen" size={20} /> Mädchen
            </span>
          </div>
          {tree.map((b) =>
            b.places.length === 1 && b.places[0]!.label === null ? (
              row(b.label, b.places[0]!, b.label, true)
            ) : (
              <div key={b.label} class="pick__building" role="group" aria-label={b.label}>
                <span class="pick__building-name">{b.label}</span>
                {b.places.map((p) => row(b.label, p, p.label ?? b.label, p.label === null))}
              </div>
            ),
          )}
        </div>
      )}
      <p class="pick__chosen" aria-live="polite">
        {path ? (
          <>
            <span class="muted">Ausgewählt:</span> <strong>{path.join(' · ')}</strong>
          </>
        ) : toilets?.length ? (
          <span class="muted">Tippe auf ein Feld.</span>
        ) : null}
      </p>
    </fieldset>
  );
}

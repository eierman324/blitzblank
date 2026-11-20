import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ToiletSummary } from '../../shared/api';
import { api } from '../lib/api';
import { buildToiletTree, genderLabel, toiletPath } from '../lib/toiletTree';
import { GenderIcon } from './icons';

/**
 * Auswahl der Toilette als Baum wie ein Wegweiser: Gebäude › Ort › Jungs/Mädchen.
 * Echte Radio-Buttons (unsichtbar), damit Tastatur, Screenreader und `required` funktionieren.
 */
export function ToiletSelect({ value, onChange, id, label = 'Welche Toilette?' }: { value: string; onChange: (slug: string) => void; id: string; label?: string }) {
  const [toilets, setToilets] = useState<ToiletSummary[] | null>(null);
  useEffect(() => {
    api.toilets().then((r) => setToilets(r.toilets), () => setToilets([]));
  }, []);

  const tree = useMemo(() => buildToiletTree(toilets ?? []), [toilets]);
  const path = toilets && value ? toiletPath(toilets, value) : null;
  let first = true;

  function leaf(t: ToiletSummary) {
    const isFirst = first;
    first = false;
    const status = !t.isOpen ? 'Geschlossen' : t.condition === 'gut' ? null : t.condition === 'kritisch' ? 'Kritisch' : 'Gemeldet';
    return (
      <label key={t.slug} class={`tree__leaf tree__leaf--${t.gender}${t.slug === value ? ' tree__leaf--selected' : ''}${t.isOpen ? '' : ' tree__leaf--closed'}`}>
        <input
          type="radio"
          name={id}
          id={isFirst ? id : undefined}
          value={t.slug}
          checked={t.slug === value}
          onChange={() => onChange(t.slug)}
          required={isFirst}
          class="visually-hidden"
        />
        <span class="tree__icon" aria-hidden="true">
          <GenderIcon gender={t.gender} size={22} />
        </span>
        <span class="tree__leaf-text">
          <span class="tree__leaf-name">{genderLabel(t)}</span>
          {status ? <span class={`tree__state tree__state--${t.isOpen ? t.condition : 'geschlossen'}`}>{status}</span> : null}
        </span>
      </label>
    );
  }

  return (
    <fieldset class="field toilet-tree">
      <legend class="field__label legend">{label}</legend>
      {toilets === null ? (
        <p class="muted">Lädt …</p>
      ) : toilets.length === 0 ? (
        <p class="muted">Keine Toiletten gefunden.</p>
      ) : (
        <ul class="tree" role="list">
          {tree.map((b) => (
            <li key={b.label} class="tree__building">
              <span class="tree__building-name">{b.label}</span>
              <ul class="tree__branch" role="list">
                {b.places.map((p) =>
                  p.label === null ? (
                    <li key={p.key} class="tree__place tree__place--bare">
                      <div class="tree__leaves">{p.toilets.map(leaf)}</div>
                    </li>
                  ) : (
                    <li key={p.key} class="tree__place">
                      <span class="tree__place-name">{p.label}</span>
                      <div class="tree__leaves">{p.toilets.map(leaf)}</div>
                    </li>
                  ),
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p class="tree__chosen" aria-live="polite">
        {path ? (
          <>
            <span class="muted">Ausgewählt:</span> <strong>{path.join(' › ')}</strong>
          </>
        ) : toilets?.length ? (
          <span class="muted">Tippe auf Jungs oder Mädchen.</span>
        ) : null}
      </p>
    </fieldset>
  );
}

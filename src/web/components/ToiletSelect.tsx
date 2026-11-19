import { useEffect, useState } from 'preact/hooks';
import type { ToiletSummary } from '../../shared/api';
import { api } from '../lib/api';

/** Auswahl der Toilette, gruppiert nach Gebäudeteil. */
export function ToiletSelect({ value, onChange, id }: { value: string; onChange: (slug: string) => void; id: string }) {
  const [toilets, setToilets] = useState<ToiletSummary[]>([]);
  useEffect(() => {
    api.toilets().then((r) => setToilets(r.toilets), () => setToilets([]));
  }, []);

  const groups = new Map<string, ToiletSummary[]>();
  for (const t of toilets) groups.set(t.area, [...(groups.get(t.area) ?? []), t]);

  // `selected` an den Optionen statt `value` am Select: die Liste lädt erst nach dem ersten Rendern
  return (
    <select id={id} class="input" key={toilets.length} onChange={(e) => onChange(e.currentTarget.value)} required>
      <option value="" disabled selected={!value}>
        {toilets.length ? 'Toilette auswählen' : 'Lädt …'}
      </option>
      {[...groups.entries()].map(([area, list]) => (
        <optgroup key={area} label={area}>
          {list.map((t) => (
            <option key={t.slug} value={t.slug} selected={t.slug === value}>
              {t.name}
              {t.isOpen ? '' : ' (geschlossen)'}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ToiletSummary } from '../../shared/api';
import { DoorSign } from '../components/DoorSign';
import { Loading, Notice } from '../components/ui';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';
import { buildToiletTree } from '../lib/toiletTree';

type Filter = 'alle' | 'jungs' | 'maedchen';
const FILTER_KEY = 'bb.filter';

function readFilter(): Filter {
  try {
    const v = localStorage.getItem(FILTER_KEY);
    return v === 'jungs' || v === 'maedchen' ? v : 'alle';
  } catch {
    return 'alle';
  }
}

export function HomePage() {
  const { me } = useSession();
  const [toilets, setToilets] = useState<ToiletSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(readFilter);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api.toilets().then(
        (r) => alive && (setToilets(r.toilets), setError(null)),
        (e) => alive && setError(errorText(e)),
      );
    void load();
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), 30_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  function choose(f: Filter) {
    setFilter(f);
    try {
      localStorage.setItem(FILTER_KEY, f);
    } catch {
      /* egal */
    }
  }

  const visible = useMemo(() => (toilets ?? []).filter((t) => filter === 'alle' || t.gender === filter || t.gender === 'alle'), [toilets, filter]);
  const tree = useMemo(() => buildToiletTree(visible), [visible]);

  const open = visible.filter((t) => t.isOpen).length;
  const clean = visible.filter((t) => t.condition === 'gut').length;

  return (
    <>
      <section class="board" aria-labelledby="board-title">
        <h1 id="board-title" class="board__headline">
          {toilets === null ? (
            'Toiletten'
          ) : (
            <>
              {open} von {visible.length} offen
            </>
          )}
        </h1>
        {toilets !== null ? (
          <p class="board__sub">
            {clean === visible.length
              ? 'Überall ist gerade nichts gemeldet.'
              : clean === 0
                ? 'Gerade ist keine Toilette ohne Meldung.'
                : `${clean} ohne Meldung, ${visible.length - clean} mit Hinweis oder geschlossen.`}
          </p>
        ) : null}

        <div class="segmented" role="radiogroup" aria-label="Toiletten filtern">
          {(['alle', 'jungs', 'maedchen'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} class="segmented__item" onClick={() => choose(f)}>
              {f === 'alle' ? 'Alle' : f === 'jungs' ? 'Jungs' : 'Mädchen'}
            </button>
          ))}
        </div>
      </section>

      {me === null ? (
        <Notice>
          <Link href="/anmelden">Melde dich an</Link>, um Probleme zu melden, Toiletten sauber zu machen und Punkte zu sammeln.
        </Notice>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {toilets === null && !error ? <Loading /> : null}

      {tree.map((b) => (
        <section key={b.label} class="area" aria-label={b.label}>
          <h2 class="area__title area__title--building">{b.label}</h2>
          {b.places.map((p) => (
            <div key={p.key} class={p.label ? 'area__place' : undefined}>
              {p.label ? <h3 class="area__place-title">{p.label}</h3> : null}
              <ul class="doors">
                {p.toilets.map((t) => (
                  <li key={t.slug}>
                    <DoorSign toilet={t} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}

      {toilets !== null && visible.length === 0 ? <Notice>Für diesen Filter gibt es keine Toiletten.</Notice> : null}
    </>
  );
}

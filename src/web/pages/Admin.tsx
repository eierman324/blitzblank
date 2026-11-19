import { useCallback, useEffect, useState } from 'preact/hooks';
import type { AdminQueue, AdminQueueCleaning, AdminQueueReport, AdminStats, AdminToilet, AdminUser, AiVerdict } from '../../shared/api';
import { REPORT_KIND_LABELS } from '../../shared/rules';
import { LoginRequired } from '../components/Layout';
import { LockIndicator } from '../components/LockIndicator';
import { Button, ButtonLink, Field, Loading, Notice, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { relativeTime } from '../lib/format';
import { navigate, useLocation } from '../lib/router';
import { useSession } from '../lib/session';

type Tab = 'pruefen' | 'toiletten' | 'nutzer';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pruefen', label: 'Prüfen' },
  { id: 'toiletten', label: 'Toiletten' },
  { id: 'nutzer', label: 'Nutzer' },
];

export function AdminPage() {
  const { me } = useSession();
  const { query } = useLocation();
  const tab = (TABS.find((t) => t.id === query.get('tab'))?.id ?? 'pruefen') as Tab;
  const [stats, setStats] = useState<AdminStats | null>(null);

  const loadStats = useCallback(() => {
    api.admin.stats().then(setStats, () => setStats(null));
  }, []);
  useEffect(() => {
    if (me?.role === 'admin') loadStats();
  }, [me?.role, loadStats]);

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginRequired what="den Admin-Bereich zu öffnen" />;
  if (me.role !== 'admin') return <Notice tone="error">Dieser Bereich ist nur für Admins.</Notice>;

  return (
    <>
      <PageTitle>Admin</PageTitle>
      {stats ? (
        <dl class="stats">
          <div>
            <dt>Zu prüfen</dt>
            <dd>{stats.queue}</dd>
          </div>
          <div>
            <dt>Offene Meldungen</dt>
            <dd>{stats.reportsOpen}</dd>
          </div>
          <div>
            <dt>Meldungen heute</dt>
            <dd>{stats.reportsToday}</dd>
          </div>
          <div>
            <dt>Reinigungen (7 Tage)</dt>
            <dd>{stats.cleaningsWeek}</dd>
          </div>
          <div>
            <dt>Besuche heute</dt>
            <dd>{stats.visitsToday}</dd>
          </div>
          <div>
            <dt>Konten</dt>
            <dd>{stats.users}</dd>
          </div>
        </dl>
      ) : null}

      <div class="segmented" role="tablist" aria-label="Admin-Bereiche">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} class="segmented__item" onClick={() => navigate(`/admin?tab=${t.id}`, { replace: true })}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pruefen' ? <QueueTab onChange={loadStats} /> : null}
      {tab === 'toiletten' ? <ToiletsTab /> : null}
      {tab === 'nutzer' ? <UsersTab myId={me.id} /> : null}
    </>
  );
}

function Verdict({ ai }: { ai: AiVerdict | null }) {
  if (!ai) return <p class="muted">Keine KI-Prüfung.</p>;
  return (
    <p class="verdict">
      <span class={`tag tag--${ai.decision === 'akzeptiert' ? 'frei' : ai.decision === 'abgelehnt' ? 'besetzt' : 'hinweis'}`}>KI: {ai.decision}</span> {ai.reason}
    </p>
  );
}

function QueueTab({ onChange }: { onChange: () => void }) {
  const [queue, setQueue] = useState<AdminQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api.admin.queue().then(setQueue, (e) => setError(errorText(e)));
    onChange();
  }, [onChange]);
  useEffect(load, [load]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!queue) return <Loading />;
  if (queue.reports.length === 0 && queue.cleanings.length === 0) return <p class="muted">Alles geprüft. Nichts zu tun.</p>;

  return (
    <>
      {queue.cleanings.length > 0 ? <h2>Reinigungen ({queue.cleanings.length})</h2> : null}
      {queue.cleanings.map((c) => (
        <CleaningReview key={c.id} item={c} onDone={load} />
      ))}
      {queue.reports.length > 0 ? <h2>Meldungen ({queue.reports.length})</h2> : null}
      {queue.reports.map((r) => (
        <ReportReview key={r.id} item={r} onDone={load} />
      ))}
    </>
  );
}

function ReportReview({ item, onDone }: { item: AdminQueueReport; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(action: 'akzeptieren' | 'ablehnen' | 'erledigt', deletePhoto = false) {
    setBusy(true);
    try {
      await api.admin.reviewReport(item.id, action, deletePhoto);
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <article class="review">
      {item.photoUrl ? <img class="review__photo" src={item.photoUrl} alt="Foto der Meldung" /> : <p class="muted">Kein Foto.</p>}
      <div class="review__body">
        <h3>
          {REPORT_KIND_LABELS[item.kind]}, {item.toilet}
        </h3>
        <p class="muted">
          {relativeTime(item.createdAt)}
          {item.by ? `, von ${item.by}` : ''}, {item.confirmations}× bestätigt
        </p>
        {item.note ? <p>„{item.note}“</p> : null}
        <Verdict ai={item.ai} />
        <div class="row">
          <Button busy={busy} onClick={() => void act('akzeptieren')}>
            Akzeptieren
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void act('ablehnen')}>
            Ablehnen
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void act('ablehnen', true)}>
            Ablehnen und Foto löschen
          </Button>
          <Button variant="quiet" disabled={busy} onClick={() => void act('erledigt')}>
            Schon erledigt
          </Button>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    </article>
  );
}

function CleaningReview({ item, onDone }: { item: AdminQueueCleaning; onDone: () => void }) {
  const [points, setPoints] = useState(item.suggestedPoints);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(action: 'akzeptieren' | 'ablehnen', deletePhotos = false) {
    setBusy(true);
    try {
      await api.admin.reviewCleaning(item.id, action, action === 'akzeptieren' ? { points } : { deletePhotos });
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <article class="review">
      <div class="before-after before-after--large">
        {item.beforeUrl ? <img src={item.beforeUrl} alt="Vorher" /> : <p class="muted">Vorher-Foto gelöscht</p>}
        {item.afterUrl ? <img src={item.afterUrl} alt="Nachher" /> : <p class="muted">Nachher-Foto gelöscht</p>}
      </div>
      <div class="review__body">
        <h3>Reinigung, {item.toilet}</h3>
        <p class="muted">
          {relativeTime(item.createdAt)}
          {item.by ? `, von ${item.by}` : ''}
        </p>
        {item.note ? <p>„{item.note}“</p> : null}
        <Verdict ai={item.ai} />
        <div class="row">
          <label class="inline-number">
            Punkte
            <input type="number" class="input input--small" min={0} max={100} value={points} onInput={(e) => setPoints(Number(e.currentTarget.value))} />
          </label>
          <Button busy={busy} onClick={() => void act('akzeptieren')}>
            Anerkennen
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void act('ablehnen')}>
            Ablehnen
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void act('ablehnen', true)}>
            Ablehnen und Fotos löschen
          </Button>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    </article>
  );
}

function ToiletsTab() {
  const [toilets, setToilets] = useState<AdminToilet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ slug: '', name: '', area: '', gender: 'jungs' as 'jungs' | 'maedchen' | 'alle' });

  useEffect(() => {
    api.admin.toilets().then((r) => setToilets(r.toilets), (e) => setError(errorText(e)));
  }, []);

  async function run(fn: () => Promise<{ toilets: AdminToilet[] }>) {
    setError(null);
    try {
      setToilets((await fn()).toilets);
    } catch (e) {
      setError(errorText(e));
    }
  }

  if (!toilets) return error ? <Notice tone="error">{error}</Notice> : <Loading />;

  return (
    <>
      <div class="row">
        <ButtonLink href="/admin/qr" variant="secondary">
          QR-Codes drucken
        </ButtonLink>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul class="admin-list">
        {toilets.map((t) => (
          <li key={t.slug} class={`admin-toilet${t.active ? '' : ' admin-toilet--inactive'}`}>
            <div class="admin-toilet__head">
              <strong>{t.name}</strong>
              <span class="muted">{t.area}</span>
              <LockIndicator condition={t.condition} />
            </div>
            <div class="row">
              <Button variant="secondary" onClick={() => void run(() => api.admin.updateToilet(t.slug, { isOpen: !t.isOpen }))}>
                {t.isOpen ? 'Schließen' : 'Öffnen'}
              </Button>
              <Button variant="quiet" onClick={() => void run(() => api.admin.updateToilet(t.slug, { active: !t.active }))}>
                {t.active ? 'Ausblenden' : 'Einblenden'}
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  const name = prompt('Neuer Name', t.name);
                  if (name && name.trim() !== t.name) void run(() => api.admin.updateToilet(t.slug, { name: name.trim() }));
                }}
              >
                Umbenennen
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  if (confirm('Neuen QR-Schlüssel erzeugen? Bereits aufgehängte QR-Codes dieser Toilette funktionieren danach nicht mehr.')) {
                    void run(() => api.admin.rotateQr(t.slug));
                  }
                }}
              >
                QR erneuern
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <form
        class="panel form"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api.admin.createToilet(form)).then(() => setForm({ slug: '', name: '', area: '', gender: 'jungs' }));
        }}
      >
        <h2>Toilette hinzufügen</h2>
        <Field label="Name" id="t-name">
          <input id="t-name" class="input" required value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} placeholder="z. B. Sporthalle Jungs" />
        </Field>
        <Field label="Gebäudeteil" id="t-area">
          <input id="t-area" class="input" required value={form.area} onInput={(e) => setForm({ ...form, area: e.currentTarget.value })} placeholder="z. B. Sporthalle" />
        </Field>
        <Field label="Kürzel für die Adresse" id="t-slug" hint="Kleinbuchstaben, Zahlen und Bindestriche, z. B. sporthalle-jungs">
          <input id="t-slug" class="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onInput={(e) => setForm({ ...form, slug: e.currentTarget.value })} />
        </Field>
        <Field label="Für" id="t-gender">
          <select id="t-gender" class="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.currentTarget.value as typeof form.gender })}>
            <option value="jungs">Jungs</option>
            <option value="maedchen">Mädchen</option>
            <option value="alle">Alle</option>
          </select>
        </Field>
        <Button type="submit">Hinzufügen</Button>
      </form>
    </>
  );
}

function UsersTab({ myId }: { myId: number }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback((term: string) => {
    api.admin.users(term).then((r) => setUsers(r.users), (e) => setError(errorText(e)));
  }, []);
  useEffect(() => search(''), [search]);

  async function run(fn: () => Promise<{ users: AdminUser[] }>) {
    setError(null);
    try {
      setUsers((await fn()).users);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <>
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          search(q);
        }}
      >
        <input class="input" type="search" placeholder="Spitzname oder Nummer" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Nutzer suchen" />
        <Button type="submit" variant="secondary">
          Suchen
        </Button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!users ? <Loading /> : null}
      <ul class="admin-list">
        {users?.map((u) => (
          <li key={u.id} class="admin-user">
            <div class="admin-user__head">
              <strong>{u.nickname ?? `Konto ${u.id}`}</strong>
              <span class="muted">
                Nr. {u.id}, {u.points} Punkte, zuletzt {relativeTime(u.lastSeenAt ?? u.createdAt)}
              </span>
              {u.role === 'admin' ? <span class="tag tag--leit">Admin</span> : null}
              {u.banned ? <span class="tag tag--besetzt">Gesperrt</span> : null}
            </div>
            {u.id !== myId ? (
              <div class="row">
                <Button variant={u.banned ? 'secondary' : 'danger'} onClick={() => void run(() => api.admin.updateUser(u.id, { banned: !u.banned }))}>
                  {u.banned ? 'Entsperren' : 'Sperren'}
                </Button>
                {u.nickname ? (
                  <Button variant="quiet" onClick={() => void run(() => api.admin.updateUser(u.id, { resetNickname: true }))}>
                    Spitzname zurücksetzen
                  </Button>
                ) : null}
                <Button
                  variant="quiet"
                  onClick={() => {
                    if (confirm(u.role === 'admin' ? 'Admin-Rechte entziehen?' : 'Zum Admin machen?')) {
                      void run(() => api.admin.updateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' }));
                    }
                  }}
                >
                  {u.role === 'admin' ? 'Admin entziehen' : 'Zum Admin machen'}
                </Button>
                <Button
                  variant="quiet"
                  onClick={() => {
                    const raw = prompt('Punkte gutschreiben (positiv) oder abziehen (negativ):', '-5');
                    const delta = Number(raw);
                    if (raw && Number.isInteger(delta) && delta !== 0) void run(() => api.admin.correctPoints(u.id, delta));
                  }}
                >
                  Punkte korrigieren
                </Button>
              </div>
            ) : (
              <p class="muted">Das bist du.</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

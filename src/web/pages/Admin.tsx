import { useCallback, useEffect, useState } from 'preact/hooks';
import type { AdminQueue, AdminQueueCleaning, AdminQueuePhoto, AdminReport, AdminStats, AdminToilet, AdminUser, AiVerdict, ReportStatus } from '../../shared/api';
import { REPORT_KIND_LABELS } from '../../shared/rules';
import { LoginRequired } from '../components/Layout';
import { LockIndicator } from '../components/LockIndicator';
import { Button, ButtonLink, Field, Loading, Notice, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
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
  const { me, config } = useSession();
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
          {config?.cleaningEnabled ? (
            <div>
              <dt>Reinigungen (7 Tage)</dt>
              <dd>{stats.cleaningsWeek}</dd>
            </div>
          ) : null}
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
  const [round, setRound] = useState(0);
  const load = useCallback(() => {
    api.admin.queue().then(setQueue, (e) => setError(errorText(e)));
    setRound((n) => n + 1);
    onChange();
  }, [onChange]);
  useEffect(load, [load]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!queue) return <Loading />;

  return (
    <>
      {queue.cleanings.length > 0 ? <h2>Reinigungen ({queue.cleanings.length})</h2> : null}
      {queue.cleanings.map((c) => (
        <CleaningReview key={c.id} item={c} onDone={load} />
      ))}
      {/* Fotos von Meldungen stehen unter „Foto unbestätigt“; Schließungen haben keine Meldung, daher eigener Abschnitt */}
      {queue.photos.length > 0 ? <h2>Fotos von Schließungen ({queue.photos.length})</h2> : null}
      {queue.photos.map((p) => (
        <PhotoReview key={p.id} item={p} onDone={load} />
      ))}
      <ReportsList round={round} onDone={load} />
    </>
  );
}

/** Anzeige-Kategorie: „foto“ ist eine unbestätigte Meldung, deren Foto noch freigegeben werden muss */
type Category = ReportStatus | 'foto';
const STATUS_LABELS: Record<Category, string> = {
  foto: 'Foto unbestätigt',
  pruefung: 'Unbestätigt',
  offen: 'Bestätigt',
  erledigt: 'Erledigt',
  abgelehnt: 'Abgelehnt',
};
const STATUS_ORDER: Category[] = ['foto', 'pruefung', 'offen', 'erledigt', 'abgelehnt'];
const categoryOf = (r: AdminReport): Category => (r.status === 'pruefung' && r.photoState === 'wartet' ? 'foto' : r.status);
const PHOTO_STATE_LABELS: Record<AdminReport['photoState'], string> = {
  keins: 'Ohne Foto',
  wartet: 'Foto wartet auf Freigabe',
  freigegeben: 'Foto freigegeben',
  geloescht: 'Foto gelöscht',
};

/** 2. Alle Meldungen, nach Status gefiltert; Status per Dropdown änderbar */
function ReportsList({ round, onDone }: { round: number; onDone: () => void }) {
  const [filter, setFilter] = useState<Category | 'alle'>('foto');
  const [items, setItems] = useState<AdminReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setItems(null);
    api.admin.reports(filter).then(
      (r) => (setItems(r.reports), setError(null)),
      (e) => setError(errorText(e)),
    );
  }, [filter, round]);

  return (
    <section class="admin-reports" aria-labelledby="admin-reports-title">
      <div class="admin-reports__head">
        <h2 id="admin-reports-title">
          Meldungen{items ? ` (${items.length}${items.length === 100 ? '+' : ''})` : ''}
        </h2>
        <label class="admin-reports__filter">
          <span class="visually-hidden">Status filtern</span>
          <select class="input input--small" value={filter} onChange={(e) => setFilter(e.currentTarget.value as Category | 'alle')}>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
            <option value="alle">Alle</option>
          </select>
        </label>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!items && !error ? <Loading /> : null}
      {items?.length === 0 ? <p class="empty">Keine Meldungen mit diesem Status.</p> : null}
      {items?.map((r) => (
        <ReportAdminItem key={r.id} item={r} onDone={onDone} />
      ))}
    </section>
  );
}

function ReportAdminItem({ item, onDone }: { item: AdminReport; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);

  const category = categoryOf(item);

  async function changeStatus(status: Category) {
    if (status === category || status === 'foto') return;
    setBusy(true);
    try {
      // Von „Foto unbestätigt“ nach „Unbestätigt“ heißt: Foto freigeben, die Meldung erscheint
      if (category === 'foto' && status === 'pruefung') await api.admin.releasePhoto(item.photoId!);
      else await api.admin.setReportStatus(item.id, status);
      dialog.toast(`Status: ${STATUS_LABELS[status]}`);
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function photo(action: 'freigeben' | 'loeschen') {
    if (action === 'loeschen') {
      const ok = await dialog.confirm({
        title: 'Foto löschen?',
        body: 'Das Foto wird endgültig gelöscht. Ist die Meldung noch unbestätigt und braucht ein Foto, wird sie mit abgelehnt.',
        confirmLabel: 'Foto löschen',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await (action === 'freigeben' ? api.admin.releasePhoto(item.photoId!) : api.admin.deletePhoto(item.photoId!));
      dialog.toast(action === 'freigeben' ? 'Foto freigegeben' : 'Foto gelöscht');
      onDone();
    } catch (e) {
      await dialog.error(e);
    } finally {
      setBusy(false);
    }
  }

  const photoTag = item.photoState === 'wartet' ? 'tag--hinweis' : item.photoState === 'freigegeben' ? 'tag--frei' : 'tag--leit';

  return (
    <article class={`review review--${category}`}>
      {item.photoUrl ? <img class="review__photo" src={item.photoUrl} alt={`Foto: ${REPORT_KIND_LABELS[item.kind]}`} loading="lazy" /> : null}
      <div class="review__body">
        <div class="review__title-row">
          <h3>
            {REPORT_KIND_LABELS[item.kind]}, {item.toilet}
          </h3>
          <label class="review__status">
            <span class="visually-hidden">Status ändern</span>
            <select
              class={`input input--small status-select status-select--${category}`}
              value={category}
              disabled={busy}
              onChange={(e) => void changeStatus(e.currentTarget.value as Category)}
            >
              {STATUS_ORDER.map((s) => (
                // „Foto unbestätigt“ lässt sich nicht wählen, nur verlassen (Foto freigeben oder entscheiden)
                <option key={s} value={s} disabled={s === 'foto' && category !== 'foto'}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p class="muted">
          {relativeTime(item.createdAt)}
          {item.by ? `, von ${item.by}` : ''} · vor Ort {item.votes.yes}× stimmt, {item.votes.no}× stimmt nicht
          {item.points > 0 ? ` · ${item.points} Punkte vergeben` : ''}
        </p>
        <p>
          <span class={`tag ${photoTag}`}>{PHOTO_STATE_LABELS[item.photoState]}</span>
        </p>
        {item.note ? <p>„{item.note}“</p> : null}
        <Verdict ai={item.ai} />
        {item.photoUrl ? (
          <div class="row">
            {item.photoState === 'wartet' ? (
              <Button variant="secondary" disabled={busy} onClick={() => void photo('freigeben')}>
                Foto freigeben
              </Button>
            ) : null}
            <Button variant="danger" disabled={busy} onClick={() => void photo('loeschen')}>
              Foto löschen
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function PhotoReview({ item, onDone }: { item: AdminQueuePhoto; onDone: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);
  async function act(release: boolean) {
    if (!release) {
      const ok = await dialog.confirm({
        title: 'Foto löschen?',
        body: 'Das Foto wird endgültig gelöscht. Braucht die Meldung ein Foto (z. B. Verschmutzt), wird sie mit abgelehnt; sonst erscheint sie ohne Foto.',
        confirmLabel: 'Löschen',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await (release ? api.admin.releasePhoto(item.id) : api.admin.deletePhoto(item.id));
      dialog.toast(release ? 'Foto freigegeben, die Meldung ist jetzt für alle sichtbar' : 'Foto gelöscht');
      onDone();
    } catch (e) {
      await dialog.error(e);
      setBusy(false);
    }
  }
  return (
    <article class="review">
      <img class="review__photo" src={item.url} alt={item.context} />
      <div class="review__body">
        <h3>
          {item.context}, {item.toilet}
        </h3>
        <p class="muted">
          {relativeTime(item.createdAt)}
          {item.by ? `, von ${item.by}` : ''}
        </p>
        {item.note ? <p>„{item.note}“</p> : null}
        <div class="row">
          <Button busy={busy} onClick={() => void act(true)}>
            Freigeben
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void act(false)}>
            Löschen
          </Button>
        </div>
      </div>
    </article>
  );
}

function CleaningReview({ item, onDone }: { item: AdminQueueCleaning; onDone: () => void }) {
  const [points, setPoints] = useState(item.suggestedPoints);
  const [busy, setBusy] = useState(false);
  const dialog = useDialog();
  async function act(action: 'akzeptieren' | 'ablehnen', deletePhotos = false) {
    if (deletePhotos) {
      const ok = await dialog.confirm({ title: 'Fotos löschen?', body: 'Die Reinigung wird abgelehnt und beide Fotos werden endgültig gelöscht.', confirmLabel: 'Ablehnen und löschen', danger: true });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await api.admin.reviewCleaning(item.id, action, action === 'akzeptieren' ? { points } : { deletePhotos });
      dialog.toast(action === 'akzeptieren' ? `Reinigung anerkannt (+${points})` : 'Reinigung abgelehnt');
      onDone();
    } catch (e) {
      await dialog.error(e);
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
      </div>
    </article>
  );
}

function ToiletsTab() {
  const dialog = useDialog();
  const [toilets, setToilets] = useState<AdminToilet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ slug: '', name: '', area: '', gender: 'jungs' as 'jungs' | 'maedchen' | 'alle' });

  useEffect(() => {
    api.admin.toilets().then((r) => setToilets(r.toilets), (e) => setError(errorText(e)));
  }, []);

  async function run(fn: () => Promise<{ toilets: AdminToilet[] }>, done?: string): Promise<boolean> {
    try {
      setToilets((await fn()).toilets);
      if (done) dialog.toast(done);
      return true;
    } catch (e) {
      await dialog.error(e);
      return false;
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
      <ul class="admin-list">
        {toilets.map((t) => (
          <li key={t.slug} class={`admin-toilet${t.active ? '' : ' admin-toilet--inactive'}`}>
            <div class="admin-toilet__head">
              <strong>{t.name}</strong>
              <span class="muted">{t.area}</span>
              <LockIndicator condition={t.condition} />
            </div>
            <div class="row">
              <Button
                variant="secondary"
                onClick={async () => {
                  if (t.isOpen) {
                    const note = await dialog.prompt({ title: `${t.name} schließen`, label: 'Grund (optional, für alle sichtbar)', initial: '', confirmLabel: 'Schließen' });
                    if (note === null) return;
                    void run(() => api.admin.updateToilet(t.slug, { isOpen: false, statusNote: note || null }), `${t.name} geschlossen`);
                  } else {
                    void run(() => api.admin.updateToilet(t.slug, { isOpen: true, statusNote: null }), `${t.name} geöffnet`);
                  }
                }}
              >
                {t.isOpen ? 'Schließen' : 'Öffnen'}
              </Button>
              {/* Wie nach dem Scannen: Problem für diese Toilette melden, ohne den QR-Code vor Ort */}
              <ButtonLink href={`/melden?t=${encodeURIComponent(t.slug)}&k=${new URL(t.qrUrl).searchParams.get('k') ?? ''}`} variant="secondary">
                Meldungsseite
              </ButtonLink>
              <Button variant="quiet" onClick={() => void run(() => api.admin.updateToilet(t.slug, { active: !t.active }), t.active ? 'Ausgeblendet' : 'Eingeblendet')}>
                {t.active ? 'Ausblenden' : 'Einblenden'}
              </Button>
              <Button
                variant="quiet"
                onClick={async () => {
                  const name = await dialog.prompt({ title: 'Toilette umbenennen', label: 'Neuer Name', initial: t.name, confirmLabel: 'Umbenennen' });
                  if (name && name !== t.name) void run(() => api.admin.updateToilet(t.slug, { name }), 'Umbenannt');
                }}
              >
                Umbenennen
              </Button>
              <Button
                variant="quiet"
                onClick={async () => {
                  const ok = await dialog.confirm({
                    title: 'QR-Code erneuern?',
                    body: `Bereits aufgehängte QR-Codes von „${t.name}“ funktionieren danach nicht mehr. Du musst den neuen Code ausdrucken und aufhängen.`,
                    confirmLabel: 'Neuen QR-Code erzeugen',
                    danger: true,
                  });
                  if (ok) void run(() => api.admin.rotateQr(t.slug), 'Neuer QR-Code erzeugt');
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
          void run(() => api.admin.createToilet(form), `${form.name} angelegt`).then((ok) => ok && setForm({ slug: '', name: '', area: '', gender: 'jungs' }));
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
  const dialog = useDialog();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback((term: string) => {
    api.admin.users(term).then((r) => (setUsers(r.users), setError(null)), (e) => setError(errorText(e)));
  }, []);
  useEffect(() => search(''), [search]);

  async function run(fn: () => Promise<{ users: AdminUser[] }>, done: string) {
    try {
      setUsers((await fn()).users);
      dialog.toast(done);
    } catch (e) {
      await dialog.error(e);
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
                <Button
                  variant={u.banned ? 'secondary' : 'danger'}
                  onClick={async () => {
                    const name = u.nickname ?? `Konto ${u.id}`;
                    if (!u.banned) {
                      const ok = await dialog.confirm({
                        title: `${name} sperren?`,
                        body: 'Das Konto wird sofort auf allen Geräten abgemeldet und kann sich nicht mehr anmelden, bis du es entsperrst.',
                        confirmLabel: 'Sperren',
                        danger: true,
                      });
                      if (!ok) return;
                    }
                    void run(() => api.admin.updateUser(u.id, { banned: !u.banned }), u.banned ? `${name} entsperrt` : `${name} gesperrt`);
                  }}
                >
                  {u.banned ? 'Entsperren' : 'Sperren'}
                </Button>
                {u.nickname ? (
                  <Button variant="quiet" onClick={() => void run(() => api.admin.updateUser(u.id, { resetNickname: true }), 'Spitzname zurückgesetzt')}>
                    Spitzname zurücksetzen
                  </Button>
                ) : null}
                <Button
                  variant="quiet"
                  onClick={async () => {
                    const toAdmin = u.role !== 'admin';
                    const ok = await dialog.confirm({
                      title: toAdmin ? 'Zum Admin machen?' : 'Admin-Rechte entziehen?',
                      body: toAdmin ? 'Admins können Meldungen prüfen, Toiletten verwalten und Nutzer sperren.' : undefined,
                      confirmLabel: toAdmin ? 'Zum Admin machen' : 'Rechte entziehen',
                      danger: !toAdmin,
                    });
                    if (ok) void run(() => api.admin.updateUser(u.id, { role: toAdmin ? 'admin' : 'user' }), toAdmin ? 'Ist jetzt Admin' : 'Admin-Rechte entzogen');
                  }}
                >
                  {u.role === 'admin' ? 'Admin entziehen' : 'Zum Admin machen'}
                </Button>
                <Button
                  variant="quiet"
                  onClick={async () => {
                    const raw = await dialog.prompt({
                      title: 'Punkte korrigieren',
                      body: 'Positive Zahl schreibt gut, negative zieht ab. Erscheint im Verlauf als Korrektur.',
                      label: 'Punkte',
                      initial: '-5',
                      type: 'number',
                      confirmLabel: 'Buchen',
                    });
                    const delta = Number(raw);
                    if (raw && Number.isInteger(delta) && delta !== 0) void run(() => api.admin.correctPoints(u.id, delta), `${delta > 0 ? '+' : ''}${delta} Punkte gebucht`);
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

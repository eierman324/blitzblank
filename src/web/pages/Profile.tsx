import { useEffect, useState } from 'preact/hooks';
import type { PointsEntry } from '../../shared/api';
import { LoginRequired } from '../components/Layout';
import { Button, ButtonLink, Field, Loading, Notice, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import { useSession } from '../lib/session';

const REASONS: Record<PointsEntry['reason'], string> = {
  meldung: 'Meldung',
  bestaetigung: 'Meldung bestätigt',
  schliessung: 'Schließung gemeldet',
  oeffnung: 'Öffnung gemeldet',
  reinigung: 'Saubergemacht',
  besuch: 'Besuch eingetragen',
  korrektur: 'Korrektur',
};

export function ProfilePage() {
  const { me, setMe } = useSession();
  const [nickname, setNickname] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [history, setHistory] = useState<PointsEntry[] | null>(null);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (me) {
      setNickname(me.nickname ?? '');
      api.myPoints().then((r) => setHistory(r.entries), () => setHistory([]));
    }
  }, [me?.id]);

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginRequired what="dein Profil zu sehen" />;

  async function save(body: { nickname?: string | null; leaderboardOptIn?: boolean }, okText: string) {
    setSaving(true);
    setMessage(null);
    try {
      setMe(await api.updateMe(body));
      setMessage({ tone: 'ok', text: okText });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    } finally {
      setSaving(false);
    }
  }

  async function logout(all: boolean) {
    await (all ? api.logoutAll() : api.logout()).catch(() => {});
    setMe(null);
    navigate('/');
  }

  async function remove() {
    setDeleting(true);
    try {
      await api.deleteMe();
      setMe(null);
      navigate('/');
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
      setDeleting(false);
    }
  }

  return (
    <>
      <PageTitle>{me.nickname ?? 'Dein Profil'}</PageTitle>

      <section class="score" aria-label="Deine Punkte">
        <div class="score__main">
          <span class="score__value">{me.points.total}</span>
          <span class="score__label">Punkte insgesamt</span>
        </div>
        <dl class="score__facts">
          <div>
            <dt>Letzte 7 Tage</dt>
            <dd>{me.points.week}</dd>
          </div>
          <div>
            <dt>Platz</dt>
            <dd>{me.rank ?? 'nicht in der Rangliste'}</dd>
          </div>
          <div>
            <dt>Meldungen</dt>
            <dd>{me.counts.reports}</dd>
          </div>
          <div>
            <dt>Reinigungen</dt>
            <dd>{me.counts.cleanings}</dd>
          </div>
          <div>
            <dt>Besuche</dt>
            <dd>{me.counts.visits}</dd>
          </div>
          <div>
            <dt>Bestätigungen</dt>
            <dd>{me.counts.confirmations}</dd>
          </div>
        </dl>
      </section>

      <section class="block" aria-labelledby="rangliste">
        <h2 id="rangliste">Rangliste</h2>
        <form
          class="form"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ nickname: nickname.trim() || null }, nickname.trim() ? 'Spitzname gespeichert.' : 'Spitzname entfernt.');
          }}
        >
          <Field label="Spitzname" id="nickname" hint="Nicht dein echter Name. 3–20 Zeichen. Wer unpassende Namen wählt, wird zurückgesetzt.">
            <div class="row">
              <input id="nickname" class="input" maxLength={20} value={nickname} onInput={(e) => setNickname(e.currentTarget.value)} autoComplete="off" />
              <Button type="submit" variant="secondary" busy={saving}>
                Speichern
              </Button>
            </div>
          </Field>
        </form>
        <label class="switch">
          <input
            type="checkbox"
            checked={me.leaderboardOptIn}
            disabled={saving || !me.nickname}
            onChange={(e) => void save({ leaderboardOptIn: e.currentTarget.checked }, e.currentTarget.checked ? 'Du bist jetzt in der Rangliste.' : 'Du bist nicht mehr in der Rangliste.')}
          />
          <span class="switch__track" aria-hidden="true" />
          <span>In der Rangliste zeigen{!me.nickname ? ' (erst Spitznamen speichern)' : ''}</span>
        </label>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </section>

      <section class="block" aria-labelledby="verlauf">
        <h2 id="verlauf">Punkteverlauf</h2>
        {history === null ? <Loading /> : null}
        {history?.length === 0 ? <p class="muted">Noch keine Punkte. Melde etwas, putze oder scanne einen QR-Code an einer Toilette.</p> : null}
        {history && history.length > 0 ? (
          <ul class="ledger">
            {history.map((h, i) => (
              <li key={i} class="ledger__row">
                <span>
                  {REASONS[h.reason]}
                  {h.toilet ? <span class="muted"> {h.toilet}</span> : null}
                </span>
                <span class="muted">{relativeTime(h.createdAt)}</span>
                <span class={`ledger__delta${h.delta < 0 ? ' ledger__delta--neg' : ''}`}>{h.delta > 0 ? `+${h.delta}` : h.delta}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {me.role === 'admin' ? (
        <section class="block">
          <h2>Admin</h2>
          <ButtonLink href="/admin" variant="secondary">
            Zum Admin-Bereich
          </ButtonLink>
        </section>
      ) : null}

      <section class="block" aria-labelledby="konto">
        <h2 id="konto">Konto</h2>
        <p class="muted">{me.hasPhone ? 'Mit WhatsApp-Nummer verknüpft.' : 'Noch keine Handynummer verknüpft.'}</p>
        <div class="row">
          <Button variant="secondary" onClick={() => void logout(false)}>
            Abmelden
          </Button>
          <Button variant="quiet" onClick={() => void logout(true)}>
            Auf allen Geräten abmelden
          </Button>
        </div>
        <details class="danger-zone">
          <summary>Konto löschen</summary>
          <p>
            Löscht dein Konto, deine Punkte und deine Fotos. Deine Meldungen bleiben ohne Bezug zu dir erhalten, damit der Toilettenstatus stimmt. Das lässt sich
            nicht rückgängig machen.
          </p>
          <Field label="Zum Bestätigen LÖSCHEN eintippen" id="delete-confirm">
            <input id="delete-confirm" class="input" value={deleteText} onInput={(e) => setDeleteText(e.currentTarget.value)} autoComplete="off" />
          </Field>
          <Button variant="danger" busy={deleting} disabled={deleteText !== 'LÖSCHEN'} onClick={() => void remove()}>
            Konto endgültig löschen
          </Button>
        </details>
      </section>
    </>
  );
}

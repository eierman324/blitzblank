import { useEffect, useState } from 'preact/hooks';
import type { PointsEntry } from '../../shared/api';
import { LoginRequired } from '../components/Layout';
import { Button, ButtonLink, Field, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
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
  const { me, config, setMe } = useSession();
  const [nickname, setNickname] = useState('');
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<PointsEntry[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const dialog = useDialog();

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
    try {
      setMe(await api.updateMe(body));
      dialog.toast(okText);
    } catch (e) {
      await dialog.error(e, 'Nicht gespeichert');
    } finally {
      setSaving(false);
    }
  }

  // Die Rangliste ist das Einzige, was auf Einwilligung beruht (Art. 6 Abs. 1 lit. a DSGVO).
  // Unter 16 braucht die Einwilligung die Zustimmung der Eltern (Art. 8 DSGVO).
  async function toggleLeaderboard(input: HTMLInputElement) {
    const on = input.checked;
    if (on) {
      input.checked = false;
      const ok = await dialog.confirm({
        title: 'In der Rangliste zeigen?',
        body: (
          <>
            <p>Dein Spitzname und deine Punkte sind dann für alle angemeldeten Nutzer sichtbar. Du kannst das jederzeit wieder ausschalten.</p>
            <p>
              <strong>Bist du unter 16?</strong> Dann frag bitte vorher deine Eltern, ob sie einverstanden sind.
            </p>
          </>
        ),
        confirmLabel: 'Ich bin 16+ oder meine Eltern sind einverstanden',
        cancelLabel: 'Lieber nicht',
      });
      if (!ok) return;
    }
    await save({ leaderboardOptIn: on }, on ? 'Du bist jetzt in der Rangliste.' : 'Du bist nicht mehr in der Rangliste.');
  }

  async function logout(all: boolean) {
    if (all) {
      const ok = await dialog.confirm({
        title: 'Auf allen Geräten abmelden?',
        body: 'Du wirst überall abgemeldet, auch hier. Zum Wiederkommen meldest du dich einfach neu an.',
        confirmLabel: 'Überall abmelden',
      });
      if (!ok) return;
    }
    await (all ? api.logoutAll() : api.logout()).catch(() => {});
    setMe(null);
    navigate('/');
    dialog.toast('Abgemeldet', 'info');
  }

  async function remove() {
    const typed = await dialog.prompt({
      title: 'Konto endgültig löschen?',
      body: 'Dein Konto, deine Punkte und deine Fotos werden gelöscht. Deine Meldungen bleiben ohne Bezug zu dir erhalten. Das lässt sich nicht rückgängig machen.',
      label: 'Zum Bestätigen LÖSCHEN eintippen',
      mustEqual: 'LÖSCHEN',
      confirmLabel: 'Endgültig löschen',
      danger: true,
    });
    if (typed === null) return;
    setDeleting(true);
    try {
      await api.deleteMe();
      setMe(null);
      navigate('/');
      await dialog.alert('Konto gelöscht', 'Dein Konto und deine Daten sind entfernt.', 'ok');
    } catch (e) {
      await dialog.error(e, 'Konto nicht gelöscht');
    } finally {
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
          {config?.cleaningEnabled ? (
            <div>
              <dt>Reinigungen</dt>
              <dd>{me.counts.cleanings}</dd>
            </div>
          ) : null}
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
            onChange={(e) => void toggleLeaderboard(e.currentTarget)}
          />
          <span class="switch__track" aria-hidden="true" />
          <span>In der Rangliste zeigen{!me.nickname ? ' (erst Spitznamen speichern)' : ''}</span>
        </label>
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
        <div class="danger-zone">
          <Button variant="danger" busy={deleting} onClick={() => void remove()}>
            Konto löschen
          </Button>
        </div>
      </section>
    </>
  );
}

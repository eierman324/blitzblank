import { useEffect, useState } from 'preact/hooks';
import type { Leaderboard, LeaderboardPeriod } from '../../shared/api';
import { Loading, Notice, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

const PERIODS: { id: LeaderboardPeriod; label: string }[] = [
  { id: 'woche', label: '7 Tage' },
  { id: 'monat', label: '30 Tage' },
  { id: 'gesamt', label: 'Gesamt' },
];

export function LeaderboardPage() {
  const { me } = useSession();
  const [period, setPeriod] = useState<LeaderboardPeriod>('woche');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBoard(null);
    api.leaderboard(period).then(setBoard, (e) => setError(errorText(e)));
  }, [period, me?.id]);

  return (
    <>
      <PageTitle sub="Freiwillig: Hier steht nur, wer mit Spitznamen mitmachen will.">Rangliste</PageTitle>

      <div class="segmented" role="radiogroup" aria-label="Zeitraum">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={period === p.id} class="segmented__item" onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      {board?.me && !board.me.optedIn && board.me.points > 0 ? (
        <Notice>
          Du hast in diesem Zeitraum {board.me.points} {board.me.points === 1 ? 'Punkt' : 'Punkte'}. <Link href="/profil">Im Profil</Link> kannst du dich in die
          Rangliste eintragen.
        </Notice>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {!board && !error ? <Loading /> : null}

      {board && board.entries.length === 0 ? <p class="empty">Noch niemand mit Punkten in diesem Zeitraum. Du könntest der oder die Erste sein.</p> : null}

      {board && board.entries.length > 0 ? (
        <ol class="ranking">
          {board.entries.map((e) => (
            <li key={`${e.rank}-${e.nickname}`} class={`ranking__row${e.isMe ? ' ranking__row--me' : ''}${e.rank <= 3 ? ` ranking__row--top${e.rank}` : ''}`}>
              <span class="ranking__rank">{e.rank}</span>
              <span class="ranking__name">
                {e.nickname}
                {e.isMe ? <span class="tag tag--leit">Du</span> : null}
              </span>
              <span class="ranking__points">{e.points}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {board?.me?.optedIn && board.me.rank && !board.entries.some((e) => e.isMe) ? (
        <p class="muted">
          Dein Platz: {board.me.rank} mit {board.me.points} Punkten.
        </p>
      ) : null}
    </>
  );
}

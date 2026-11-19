const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto' });
const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function relativeTime(iso: string | null): string {
  if (!iso) return '';
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'gerade eben';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), 'day');
  return dateFmt.format(new Date(iso));
}

export function dateTime(iso: string): string {
  return dateFmt.format(new Date(iso));
}

export function pointsLabel(n: number): string {
  return `${n > 0 ? '+' : ''}${n} ${Math.abs(n) === 1 ? 'Punkt' : 'Punkte'}`;
}

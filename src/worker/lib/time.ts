export const nowIso = (): string => new Date().toISOString();
export const minutesFromNow = (min: number): string => new Date(Date.now() + min * 60_000).toISOString();
export const minutesAgo = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
export const daysAgo = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();

/** Beginn des heutigen Tages in Europe/Berlin als ISO-Zeitpunkt (UTC). Für Tageslimits. */
export function startOfBerlinDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const sinceMidnightMs = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 + now.getMilliseconds();
  return new Date(now.getTime() - sinceMidnightMs).toISOString();
}

export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** "YYYY-MM-DD" for `date` in the given IANA timezone. */
export function dateKeyFor(timezone: string, date: Date = new Date()): string {
  const tz = isValidTimezone(timezone) ? timezone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Hour of day (0–23) in the given timezone. */
export function hourIn(timezone: string, date: Date = new Date()): number {
  const tz = isValidTimezone(timezone) ? timezone : 'UTC';
  const h = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(date);
  return Number.parseInt(h, 10) % 24;
}

const toUTC = (dateKey: string) => new Date(`${dateKey}T00:00:00Z`);
const fromUTC = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(dateKey: string, days: number): string {
  const d = toUTC(dateKey);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUTC(d);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(dateKey: string): number {
  return toUTC(dateKey).getUTCDay();
}

/** Monday of the week containing dateKey. */
export function weekStartOf(dateKey: string): string {
  const wd = weekdayOf(dateKey);
  const delta = wd === 0 ? -6 : 1 - wd;
  return addDays(dateKey, delta);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

/** Inclusive list of dateKeys ending at `end`, `count` long. */
export function lastNDays(end: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(addDays(end, -i));
  return out;
}

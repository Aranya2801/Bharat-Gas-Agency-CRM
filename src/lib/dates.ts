// All dates in the app are plain yyyy-mm-dd strings. Doing arithmetic in UTC
// avoids the off-by-one bugs you get around IST midnight.

const DAY = 86_400_000;

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseISO(s: string): Date {
  return new Date(s + 'T00:00:00Z');
}

export function addDays(s: string, n: number): string {
  return toISO(new Date(parseISO(s).getTime() + Math.round(n) * DAY));
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / DAY);
}

export function todayISO(): string {
  // local calendar date, not UTC, so a booking made at 1am IST lands on the right day
  const d = new Date();
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

export function monthOf(s: string): number {
  return Number(s.slice(5, 7)) - 1;
}

export function fmtDate(s?: string): string {
  if (!s) return '-';
  return parseISO(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function fmtINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

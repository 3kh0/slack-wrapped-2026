import type { Stats } from "./stats";

// the sample as utc timestamps, one weight per stratum, so the hour, weekday and day stats can be redone in any time zone
export type Pulse = { w: number; ts: number[] }[];

export type Local = { year: number; month: number; date: string; hour: number; weekday: number };

const WEEKDAYS: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export function localizer(tz: string): (ts: number) => Local {
  let fmt: Intl.DateTimeFormat;
  const opts: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  };
  try {
    fmt = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: tz });
  } catch {
    fmt = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });
  }
  return (ts) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
    return {
      year: Number(p.year),
      month: Number(p.month) - 1,
      date: `${p.year}-${p.month}-${p.day}`,
      hour: Number(p.hour) % 24,
      weekday: WEEKDAYS[p.weekday] ?? 0,
    };
  };
}

export const argmax = (xs: number[]) => xs.reduce((best, x, i) => (x > xs[best] ? i : best), 0);

const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / 864e5;

export function longestRun(dates: string[]): number {
  const days = [...new Set(dates.map(dayNum))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] - days[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

// every stat that depends on which time zone the clock is read in; months and day counts only mean something when the sample is the whole year
export function timed(pulse: Pulse, tz: string, complete: boolean) {
  const local = localizer(tz);
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  const months = Array(12).fill(0);
  const days = new Map<string, number>();
  let weight = 0;
  let night = 0;
  let weekend = 0;
  let first = Infinity;
  for (const { w, ts } of pulse)
    for (const t of ts) {
      const at = local(t);
      hours[at.hour] += w;
      weekdays[at.weekday] += w;
      months[at.month] += w;
      days.set(at.date, (days.get(at.date) ?? 0) + 1);
      weight += w;
      if (at.hour < 5) night += w;
      if (at.weekday >= 5) weekend += w;
      first = Math.min(first, t);
    }
  const top = [...days].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    hours: hours.map(Math.round),
    peakHour: argmax(hours),
    nightShare: night / (weight || 1),
    weekdays: weekdays.map(Math.round),
    busiestWeekday: argmax(weekdays),
    weekendShare: weekend / (weight || 1),
    activeDays: days.size,
    longestStreak: complete ? longestRun([...days.keys()]) : null,
    busiestDay: complete && top ? { date: top[0], count: top[1] } : null,
    firstDate: Number.isFinite(first) ? local(first).date : null,
    ...(complete ? { months: months.map(Math.round), busiestMonth: argmax(months) } : {}),
  };
}

// results saved before pulse existed keep the time zone slack had on file
export function localize(s: Stats, tz: string): Stats {
  if (!s.pulse) return s;
  const { firstDate, ...t } = timed(s.pulse, tz, s.complete);
  return {
    ...s,
    ...t,
    firstMessage: s.firstMessage && firstDate ? { ...s.firstMessage, date: firstDate } : s.firstMessage,
  };
}

import type { Dataset, Me, Msg, ReactionPage, SearchPage, Stratum } from "./types";

export type Range = { after: string; before: string };

export interface Api {
  me(): Promise<Me>;
  search(q: Range & { page: number }): Promise<SearchPage>;
  reactions(cursor?: string): Promise<ReactionPage>;
}

export type Progress = { phase: "messages" | "reactions"; done: number; total: number; messages: number };

export type CollectOptions = {
  year: number;
  me?: Me;
  now?: Date;
  // users with at most this many result pages get every message fetched
  maxCompletePages?: number;
  extraPages?: number;
  reactionPages?: number;
  onProgress?: (p: Progress) => void;
  random?: () => number;
};

const MAX_SEARCH_PAGE = 100;

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

// slack's after:/before: are both exclusive
export const yearRange = (year: number): Range => ({ after: day(year - 1, 11, 31), before: day(year + 1, 0, 1) });
export const monthRange = (year: number, m: number): Range => ({ after: day(year, m, 0), before: day(year, m + 1, 1) });

const key = (m: Msg) => `${m.channelId}:${m.ts}`;

function dedupe(msgs: Msg[]): Msg[] {
  const seen = new Map<string, Msg>();
  for (const m of msgs) seen.set(key(m), m);
  return [...seen.values()];
}

export async function collect(api: Api, opts: CollectOptions): Promise<Dataset> {
  const { year, now = new Date(), maxCompletePages = 10, extraPages = 6, reactionPages = 5, onProgress } = opts;
  const random = opts.random ?? Math.random;
  const me = opts.me ?? (await api.me());
  const yr = yearRange(year);
  const first = await api.search({ ...yr, page: 1 });

  let strata: Stratum[];
  let complete: boolean;
  let done = 1;
  let fetched = first.messages.length;
  const report = (total: number) => onProgress?.({ phase: "messages", done, total, messages: fetched });

  if (first.pages <= maxCompletePages) {
    complete = true;
    const msgs = [...first.messages];
    report(Math.max(first.pages, 1));
    for (let p = 2; p <= first.pages; p++) {
      const r = await api.search({ ...yr, page: p });
      msgs.push(...r.messages);
      done++;
      fetched += r.messages.length;
      report(first.pages);
    }
    const all = dedupe(msgs);
    strata = [{ label: String(year), total: Math.max(first.total, all.length), messages: all }];
  } else {
    complete = false;
    const months = [...Array(12).keys()].filter((m) => Date.UTC(year, m, 1) <= now.getTime());
    const planned = 1 + months.length + extraPages;
    fetched = 0;
    const sampled: { label: string; range: Range; total: number; pages: number; got: Set<number>; messages: Msg[] }[] =
      [];
    for (const m of months) {
      const range = monthRange(year, m);
      const r = await api.search({ ...range, page: 1 });
      done++;
      fetched += r.messages.length;
      sampled.push({
        label: range.before,
        range,
        total: r.total,
        pages: r.pages,
        got: new Set([1]),
        messages: r.messages,
      });
      report(planned);
    }
    for (let i = 0; i < extraPages; i++) {
      const open = sampled.filter((s) => s.got.size < Math.min(s.pages, MAX_SEARCH_PAGE) && s.messages.length > 0);
      if (!open.length) break;
      const target = open.reduce((a, b) => (b.total / b.messages.length > a.total / a.messages.length ? b : a));
      const choices = [...Array(Math.min(target.pages, MAX_SEARCH_PAGE) - 1).keys()]
        .map((n) => n + 2)
        .filter((n) => !target.got.has(n));
      const page = choices[Math.floor(random() * choices.length)];
      const r = await api.search({ ...target.range, page });
      target.got.add(page);
      target.messages.push(...r.messages);
      done++;
      fetched += r.messages.length;
      report(planned);
    }
    strata = sampled.map((s) => ({ label: s.label, total: s.total, messages: dedupe(s.messages) }));
    // months that each fit on one page are fetched in full even on this path
    complete = sampled.every((s) => s.got.size >= s.pages);
  }

  const start = Date.UTC(year, 0, 1) / 1000;
  const end = Date.UTC(year + 1, 0, 1) / 1000;
  const reactions: Dataset["reactions"] = [];
  let cursor: string | undefined;
  let reactionsComplete = false;
  for (let p = 0; p < reactionPages; p++) {
    onProgress?.({ phase: "reactions", done: p, total: reactionPages, messages: fetched });
    const r = await api.reactions(cursor);
    const inYear = r.items.filter((i) => i.ts >= start && i.ts < end);
    reactions.push(...inYear);
    cursor = r.next;
    if (!cursor) {
      reactionsComplete = !r.cutShort;
      break;
    }
    // reactions.list is newest first and has no reaction time, so message ts stands in for it
    if (r.items.length && r.items.every((i) => i.ts < start)) {
      reactionsComplete = true;
      break;
    }
  }

  return { year, me, strata, complete, reactions, reactionsComplete };
}

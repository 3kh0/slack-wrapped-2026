import { monthRange, type Range } from "./collect";
import { channelCandidates } from "./stats";
import type { Dataset, Kind, Peel, SearchPage } from "./types";

export interface ChannelApi {
  // a page of your messages matching the filter, or null when the search failed
  page(filter: string, page: number): Promise<SearchPage | null>;
  // how many of your messages match the filter, or null when the search failed
  total(filter: string): Promise<number | null>;
}

export type ChannelOptions = {
  first?: number;
  rounds?: number;
  // rounds past `rounds`, only while the last one still found a top five channel
  extraRounds?: number;
  pages?: number;
  perRound?: number;
  dms?: number;
  random?: () => number;
};

type Ref = { id: string; name: string; kind: Kind };

const between = (r: Range) => `after:${r.after} before:${r.before}`;

// search.messages has no per-channel counts, so every exact count is one search; the sample picks which channels get one.
// a sampled page is a few hours of one conversation, so channels that are steady but never the busiest stay hidden;
// later rounds sample again with everything already counted (and the biggest dms) excluded, so they surface
export async function countChannels(
  api: ChannelApi,
  data: Dataset,
  range: Range,
  opts: ChannelOptions = {},
): Promise<{ totals: Record<string, number>; kinds: Record<string, Kind>; peels: Peel[] } | null> {
  const { first = 10, rounds = 2, extraRounds = 1, pages = 2, perRound = 4, dms = 5 } = opts;
  const random = opts.random ?? Math.random;
  const totals: Record<string, number> = {};
  const kinds: Record<string, Kind> = {};
  const counted = new Set<string>();
  const count = async (refs: Ref[]) => {
    for (const c of refs) {
      const n = await api.total(`in:<#${c.id}> ${between(range)}`);
      if (n === null) return false;
      totals[c.name] = n;
      kinds[c.name] = c.kind;
      counted.add(c.id);
    }
    return true;
  };

  const start = channelCandidates(data, first);
  if (!start.length || !(await count(start))) return null;

  const weight = new Map<string, number>();
  for (const s of data.strata) {
    const w = s.messages.length ? s.total / s.messages.length : 0;
    for (const m of s.messages)
      if (m.kind === "dm" || m.kind === "group") weight.set(m.channelId, (weight.get(m.channelId) ?? 0) + w);
  }
  const loud = [...weight].sort((a, b) => b[1] - a[1]).slice(0, dms);
  const all = data.strata.reduce((n, s) => n + s.total, 0);
  const months = data.strata.map((s, i) => ({ total: s.total, range: monthRange(data.year, i) }));

  const peels: Peel[] = [];
  const fifth = () => Object.values(totals).sort((a, b) => b - a)[4] ?? 0;
  for (let round = 0; round < rounds + extraRounds; round++) {
    const excluded = [...counted, ...loud.map(([id]) => id)];
    const without = excluded.map((id) => `-in:<#${id}>`).join(" ");
    const known = Object.values(totals).reduce((a, b) => a + b, 0) + loud.reduce((a, [, w]) => a + w, 0);
    const left = Math.max(0.02, 1 - known / Math.max(all, 1));
    const seen = new Map<string, { name: string; kind: Kind; n: number }>();
    const peel: Peel = { excluded: excluded.length, pages: [], found: [] };
    const used = new Set<string>();
    // one query only reaches its first 100 pages, so pick a month by size and then a page inside it
    const pickPage = () => {
      for (let tries = 0; ; tries++) {
        let pick = random() * all;
        const month = months.find((m) => (pick -= m.total) < 0) ?? months[months.length - 1];
        const page = 1 + Math.floor(random() * Math.max(1, Math.min(100, Math.ceil((month.total * left) / 100))));
        if (!used.has(`${month.range.before}:${page}`) || tries > 5) return { month, page };
      }
    };
    for (let p = 0; p < pages; p++) {
      let { month, page } = pickPage();
      const filter = `${between(month.range)} ${without}`;
      let r = await api.page(filter, page);
      if (r && !r.messages.length && r.pages > 0)
        r = await api.page(filter, (page = 1 + Math.floor(random() * r.pages)));
      if (!r) return { totals, kinds, peels };
      used.add(`${month.range.before}:${page}`);
      const leaked = r.messages.filter((m) => excluded.includes(m.channelId)).length;
      peel.pages.push({ month: month.range.before, page, left: r.total, fetched: r.messages.length, leaked });
      for (const m of r.messages)
        if (m.channelName && !counted.has(m.channelId))
          seen.set(m.channelId, { name: m.channelName, kind: m.kind, n: (seen.get(m.channelId)?.n ?? 0) + 1 });
    }
    const next = [...seen]
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, perRound)
      .map(([id, s]) => ({ id, name: s.name, kind: s.kind }));
    peel.found = next.map((c) => c.name);
    peels.push(peel);
    if (!next.length || !(await count(next))) break;
    if (round + 1 >= rounds && !next.some((c) => totals[c.name] >= fifth())) break;
  }
  return { totals, kinds, peels };
}

import { argmax, localizer, timed, type Local, type Pulse } from "./rhythm";
import { clean, display, emojiIn, interestingWords, swearsIn, wordsIn } from "./text";
import type { ChannelInfo, Dataset, Kind, Msg, VoteSide } from "./types";
import { VOTE_THRESHOLD } from "./votes";

// public is only set when a search result said so; anything unflagged is treated as private
export type Ranked = { name: string; count: number; public?: true };
export type Snippet = { text: string; link: string | null };

export type Person = { id: string; count: number; name?: string; avatar?: string | null };

export type VoteHighlight = {
  count: number;
  kind?: Kind;
  // how many of your messages got this reaction at all, and how many we could check
  total: number;
  exhaustive: boolean;
  date: string;
  channel: string | null;
  text: string | null;
  permalink: string | null;
};

// links counts messages that have one; linksExact says it came from search and not the sample
export type Facts = { questions: number; links: number; linksExact?: boolean; people: number; longest: number };

export type More = {
  lastYear: number | null;
  memberSince: string | null;
  reactedShare: number | null;
  pinned: number | null;
  votesPending: { up: number; down: number; star?: number } | null;
  // public channels you're in, with the ones you posted in this year first
  memberOf: { name: string; posted: boolean }[] | null;
  lurking: number | null;
  hackatime: {
    hours: number;
    languages: { name: string; hours: number }[];
    projects: { name: string; hours: number }[];
    projectCount: number;
  } | null;
};

export type Stats = {
  year: number;
  user: { id: string; name: string; avatar: string | null };
  complete: boolean;
  total: number;
  perDay: number;
  months: number[];
  busiestMonth: number;
  hours: number[];
  peakHour: number;
  nightShare: number;
  weekdays: number[];
  busiestWeekday: number;
  weekendShare: number;
  topChannels: Ranked[];
  topChannelsExact: boolean;
  // member counts and creators for the top channels, from flaron
  channelInfo: Record<string, ChannelInfo>;
  channelCount: number;
  // channelCount and which public channels you posted in are exact; older results lack it
  postedExact?: boolean;
  kindShare: Record<Kind, number>;
  threadShare: number;
  topEmoji: Ranked[];
  topReactions: Ranked[];
  reactionsGiven: number;
  topWords: Ranked[];
  wordsTotal: number;
  avgWords: number;
  longest: { words: number; channel: string | null } | null;
  firstMessage: { date: string; channel: string | null; text: string | null } | null;
  activeDays: number;
  longestStreak: number | null;
  busiestDay: { date: string; count: number } | null;
  votes: { up: VoteHighlight | null; down: VoteHighlight | null; star?: VoteHighlight | null };
  facts: Facts;
  more: More;
  // messages with at least one swear in them, and the word you reached for most
  swears: { messages: number; share: number; top: string | null } | null;
  // who you dm'd most; name and avatar are looked up when the result is saved
  favorite: { id: string; count: number; exact: boolean; name?: string; avatar?: string | null } | null;
  // the next few people you dm'd most after your favorite, counted the same way; optional since older results lack it
  closeBehind?: Person[];
  // a few public-channel messages to float behind the total; never dms or private channels
  snippets: Snippet[];
  // the same, from your top channel only
  channelSnippets: Snippet[];
  pulse?: Pulse;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

class Tally {
  m = new Map<string, number>();
  add(k: string, w = 1) {
    this.m.set(k, (this.m.get(k) ?? 0) + w);
  }
  top(n: number): Ranked[] {
    return [...this.m]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, n)
      .map(([name, count]) => ({ name, count: Math.round(count) }));
  }
  get size() {
    return this.m.size;
  }
}

function highlight(side: VoteSide | undefined, local: (ts: number) => Local): VoteHighlight | null {
  const best = side?.best;
  if (!side || !best?.count || best.count <= VOTE_THRESHOLD) return null;
  return {
    count: best.count,
    kind: best.kind,
    total: side.total,
    exhaustive: side.checked >= side.total,
    date: local(best.ts).date,
    channel: best.channelName || null,
    text: best.kind === "public" && best.text ? display(best.text).slice(0, 280) : null,
    permalink: best.permalink,
  };
}

// a sampled page is a run of consecutive messages, so one busy day can make a channel look far bigger than it is
export function channelCandidates(data: Dataset, n = 10): { id: string; name: string; kind: Kind }[] {
  if (data.complete) return [];
  const seen = new Map(data.strata.flatMap((s) => s.messages.map((m) => [m.channelName, m])));
  return sampledChannels(data)
    .top(n)
    .map((r) => ({ id: seen.get(r.name)?.channelId ?? "", name: r.name, kind: seen.get(r.name)?.kind ?? "private" }));
}

function sampledChannels(data: Dataset): Tally {
  const t = new Tally();
  for (const s of data.strata) {
    const w = s.messages.length ? s.total / s.messages.length : 0;
    for (const m of s.messages) if (m.channelName) t.add(m.channelName, w);
  }
  return t;
}

// what the sample saw per channel, so a missing top channel can be traced to the sample or the totals
export function channelDebug(data: Dataset, stats: Stats) {
  const raw = new Tally();
  const kinds = new Map<string, Kind>();
  for (const s of data.strata)
    for (const m of s.messages) {
      const name = m.channelName || `(${m.kind})`;
      raw.add(name);
      kinds.set(name, m.kind);
    }
  const weighted = new Map(sampledChannels(data).m);
  return {
    complete: data.complete,
    total: stats.total,
    sampled: data.strata.reduce((n, s) => n + s.messages.length, 0),
    strata: data.strata.map((s) => ({ label: s.label, total: s.total, fetched: s.messages.length })),
    channels: raw.top(Infinity).map((r) => ({
      name: r.name,
      kind: kinds.get(r.name),
      sampled: r.count,
      estimate: Math.round(weighted.get(r.name) ?? 0),
    })),
    candidates: channelCandidates(data),
    channelTotals: data.channelTotals ?? null,
    dmTotals: data.dmTotals ?? null,
    peels: data.channelPeels ?? null,
    topChannels: stats.topChannels,
  };
}

// share cards and the summary can leave the app, so they only ever name a public channel
export const publicTop = (s: Stats) => s.topChannels.find((c) => c.public)?.name ?? null;

function favorites(data: Dataset, sampled: Tally): Pick<Stats, "favorite" | "closeBehind"> {
  const exact = data.dmTotals && Object.keys(data.dmTotals).length ? exactTop(data.dmTotals, 5) : null;
  const [top, ...rest] = exact ?? sampled.top(5);
  return {
    favorite: top ? { id: top.name, count: top.count, exact: data.complete || !!exact } : null,
    closeBehind: rest.map((r) => ({ id: r.name, count: r.count })),
  };
}

function exactTop(totals: Record<string, number>, n = 5): Ranked[] {
  const t = new Tally();
  for (const [name, n] of Object.entries(totals)) if (n > 0) t.add(name, n);
  return t.top(n);
}

// stable shuffle so the same data always floats the same messages
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

// slack ts values have six decimals, which a double holds exactly enough for toFixed to round-trip
const slackTs = (ts: number) => ts.toFixed(6);

export function permalink(m: Msg): string | null {
  if (m.kind !== "public" || !m.channelId) return null;
  const base = `https://hackclub.slack.com/archives/${m.channelId}/p${slackTs(m.ts).replace(".", "")}`;
  return m.parent ? `${base}?thread_ts=${slackTs(m.parent)}&cid=${m.channelId}` : base;
}

export function snippets(msgs: Msg[], n = 48): Snippet[] {
  const seen = new Set<string>();
  return msgs
    .filter((m) => m.kind === "public")
    .map((m) => ({
      text: display(m.text).replace(/\s+/g, " ").trim(),
      link: permalink(m),
      key: hash(`${m.channelId}:${m.ts}`),
    }))
    .filter((x) => x.text.length >= 12 && x.text.length <= 220 && !/^https?:\S+$/.test(x.text))
    .sort((a, b) => a.key - b.key)
    .filter((x) => !seen.has(x.text) && seen.add(x.text))
    .slice(0, n)
    .map(({ text, link }) => ({ text, link }));
}

function more(data: Dataset, total: number, posted: Set<string>, local: (ts: number) => Local): More {
  const x = data.extras;
  const member = data.memberOf?.length ? data.memberOf : null;
  return {
    lastYear: x?.lastYear ?? null,
    memberSince: x?.firstEver ? local(x.firstEver).date : null,
    reactedShare: x?.reacted != null && total ? Math.min(1, x.reacted / total) : null,
    pinned: x?.pinned ?? null,
    votesPending: data.votesPending ?? null,
    memberOf:
      member &&
      [...member]
        .sort((a, b) => Number(posted.has(b.id)) - Number(posted.has(a.id)) || a.name.localeCompare(b.name))
        .map((c) => ({ name: c.name, posted: posted.has(c.id) })),
    lurking: member && member.filter((c) => !posted.has(c.id)).length,
    hackatime: data.hackatime
      ? {
          hours: Math.round(data.hackatime.seconds / 3600),
          languages: data.hackatime.languages.map((l) => ({ name: l.name, hours: Math.round(l.seconds / 360) / 10 })),
          projects: (data.hackatime.projects ?? []).map((p) => ({
            name: p.name,
            hours: Math.round(p.seconds / 360) / 10,
          })),
          projectCount: data.hackatime.projectCount ?? 0,
        }
      : null,
  };
}

export function computeStats(data: Dataset, now = new Date()): Stats {
  const local = localizer(data.me.tz);
  const total = sum(data.strata.map((s) => s.total));
  const weighted: { msg: Msg; w: number }[] = [];
  for (const s of data.strata) {
    if (!s.messages.length) continue;
    const w = s.total / s.messages.length;
    for (const msg of s.messages) weighted.push({ msg, w });
  }
  const sampleWeight = sum(weighted.map((x) => x.w)) || 1;
  const share = (pred: (x: (typeof weighted)[number]) => boolean) =>
    sum(weighted.filter(pred).map((x) => x.w)) / sampleWeight;

  const channels = new Tally();
  const kinds = new Map<string, Kind>(Object.entries(data.channelKinds ?? {}));
  const allChannels = new Set<string>();
  const emoji = new Tally();
  const words = new Tally();
  let wordCount = 0;
  let emojiCount = 0;
  let longest: { words: number; channel: string | null } | null = null;
  let questions = 0;
  let links = 0;
  const people = new Set<string>();
  const postedPublic = new Set<string>();
  const swears = new Tally();
  let swore = 0;
  const peers = new Tally();

  for (const { msg, w } of weighted) {
    allChannels.add(msg.channelId);
    if (msg.channelName) channels.add(msg.channelName, w);
    if (msg.kind === "public") postedPublic.add(msg.channelId);
    if (msg.channelName && !kinds.has(msg.channelName)) kinds.set(msg.channelName, msg.kind);
    // once per message, so one message spamming an emoji can't swamp a sampled estimate
    const e = new Set(emojiIn(msg.text));
    emojiCount += e.size * w;
    for (const name of e) emoji.add(name, w);
    const n = wordsIn(msg.text).length;
    wordCount += n * w;
    if (!longest || n > longest.words) longest = { words: n, channel: msg.kind === "public" ? msg.channelName : null };
    for (const word of new Set(interestingWords(msg.text))) words.add(word, w);
    if (/\?\s*$/.test(clean(msg.text))) questions += w;
    const sw = swearsIn(msg.text);
    if (sw.length) swore += w;
    for (const root of sw) swears.add(root, w);
    if (/<https?:/.test(msg.text)) links += w;
    if (msg.peer && msg.peer !== data.me.id) peers.add(msg.peer, w);
    for (const [, id] of msg.text.matchAll(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g)) if (id !== data.me.id) people.add(id);
  }

  const pulse: Pulse = data.strata
    .filter((x) => x.messages.length)
    .map((x) => ({
      w: Math.round((x.total / x.messages.length) * 1000) / 1000,
      ts: x.messages.map((m) => Math.floor(m.ts)),
    }));
  const { firstDate, ...time } = timed(pulse, data.me.tz, data.complete);
  const months =
    time.months ??
    Object.assign(
      Array(12).fill(0),
      data.strata.map((x) => x.total),
    );

  const reactions = new Tally();
  for (const r of data.reactions) for (const name of r.names) reactions.add(name.split("::")[0]);

  const earliest = weighted.reduce<(typeof weighted)[number] | null>(
    (a, b) => (!a || b.msg.ts < a.msg.ts ? b : a),
    null,
  );
  const firstMessage = earliest && {
    date: firstDate ?? "",
    channel: earliest.msg.kind === "public" ? earliest.msg.channelName : null,
    text: earliest.msg.kind === "public" ? display(earliest.msg.text).slice(0, 280) : null,
  };

  const yearStart = Date.UTC(data.year, 0, 1);
  const yearEnd = Date.UTC(data.year + 1, 0, 1);
  const elapsedDays = Math.max(1, Math.ceil((Math.min(now.getTime(), yearEnd) - yearStart) / 864e5));

  const kindShare = {
    public: share((x) => x.msg.kind === "public"),
    private: share((x) => x.msg.kind === "private"),
    dm: share((x) => x.msg.kind === "dm"),
    group: share((x) => x.msg.kind === "group"),
  };
  const threadShare = share((x) => x.msg.thread);
  const avgWords = weighted.length ? wordCount / sampleWeight : 0;

  const stats: Stats = {
    year: data.year,
    user: { id: data.me.id, name: data.me.name, avatar: data.me.avatar },
    complete: data.complete,
    total,
    perDay: total / elapsedDays,
    ...time,
    months,
    busiestMonth: time.busiestMonth ?? argmax(months),
    topChannels: (data.channelTotals ? exactTop(data.channelTotals) : channels.top(5)).map((c) =>
      kinds.get(c.name) === "public" ? { ...c, public: true as const } : c,
    ),
    topChannelsExact: data.complete || !!data.channelTotals,
    channelInfo: {},
    channelCount: data.postedIn?.length ?? allChannels.size,
    postedExact: data.complete || !!data.postedIn,
    kindShare,
    threadShare,
    topEmoji: emoji.top(5),
    topReactions: reactions.top(5),
    reactionsGiven: sum(data.reactions.map((r) => r.names.length)),
    topWords: words.top(40),
    wordsTotal: Math.round(wordCount),
    avgWords,
    longest,
    firstMessage,
    votes: {
      up: highlight(data.votes?.up, local),
      down: highlight(data.votes?.down, local),
      star: highlight(data.votes?.star, local),
    },
    more: more(data, total, data.postedIn ? new Set(data.postedIn) : postedPublic, local),
    snippets: snippets(
      weighted.map((x) => x.msg),
      48,
    ),
    channelSnippets: [],
    pulse,
    swears: weighted.length
      ? { messages: Math.round(swore), share: swore / sampleWeight, top: swears.top(1)[0]?.name ?? null }
      : null,
    ...favorites(data, peers),
    facts: {
      questions: Math.round(questions),
      links: data.extras?.links ?? Math.round(links),
      linksExact: data.complete || data.extras?.links != null,
      people: people.size,
      longest: longest?.words ?? 0,
    },
  };
  const home = stats.topChannels[0]?.name;
  if (home)
    stats.channelSnippets = snippets(
      weighted.map((x) => x.msg).filter((m) => m.kind === "public" && m.channelName === home),
      30,
    );
  return stats;
}

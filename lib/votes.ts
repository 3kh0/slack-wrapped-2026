import type { Range } from "./collect";
import type { Candidate, ReactedPage, VoteSide, Votes } from "./types";

export const UPVOTE = "upvote";
export const DOWNVOTE = "downvote";
export const STAR = "star";
// a vote only counts as a highlight past this many
export const VOTE_THRESHOLD = 5;

export interface VoteApi {
  reacted(emoji: string, range: Range, page: number): Promise<ReactedPage>;
  count(c: Candidate, emoji: string): Promise<number>;
}

export type Scan = { up: ReactedPage; down: ReactedPage; star: ReactedPage };

export async function scanVotes(api: VoteApi, range: Range): Promise<Scan> {
  return {
    up: await api.reacted(UPVOTE, range, 1),
    down: await api.reacted(DOWNVOTE, range, 1),
    star: await api.reacted(STAR, range, 1),
  };
}

// search can say which messages got a reaction but not how many, so every candidate gets its own reactions.get
async function side(api: VoteApi, emoji: string, range: Range, first: ReactedPage, maxPages: number, cap: number) {
  const all = new Map<string, Candidate>();
  const add = (p: ReactedPage) => p.candidates.forEach((c) => all.set(`${c.channelId}:${c.rawTs}`, c));
  add(first);
  const fromSearch = first.candidates.some((c) => c.count !== null);
  // results are newest first, so the cap keeps the most recent candidates
  const pages = fromSearch ? maxPages : Math.min(maxPages, Math.ceil(cap / 100));
  for (let p = 2; p <= Math.min(first.pages, pages); p++) add(await api.reacted(emoji, range, p));
  let best: Candidate | null = null;
  for (const c of [...all.values()].slice(0, fromSearch ? undefined : cap)) {
    const n = fromSearch ? (c.count ?? 0) : await api.count(c, emoji);
    if (n > (best?.count ?? 0)) best = { ...c, count: n };
  }
  return {
    side: { total: first.total, best, checked: Math.min(all.size, fromSearch ? all.size : cap) } satisfies VoteSide,
    fromSearch,
  };
}

export async function countVotes(api: VoteApi, range: Range, scan: Scan, cap = 200, maxPages = 20): Promise<Votes> {
  const up = await side(api, UPVOTE, range, scan.up, maxPages, cap);
  const down = await side(api, DOWNVOTE, range, scan.down, maxPages, cap);
  const star = await side(api, STAR, range, scan.star, maxPages, cap);
  return {
    up: up.side,
    down: down.side,
    star: star.side,
    countsFromSearch: up.fromSearch || down.fromSearch || star.fromSearch,
  };
}

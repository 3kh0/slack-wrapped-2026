import { toCandidate, toMsg, toReacted, type SlackMatch, type SlackReactionItem } from "./normalize";
import { slack, SlackError } from "./slack";
import type { Candidate, Me, ReactedPage, ReactionPage, SearchPage } from "./types";
import type { Range } from "./collect";
import { log } from "./log";

type Profile = { display_name?: string; real_name?: string; image_192?: string; image_512?: string };
type UserInfo = { user: { id: string; name: string; real_name?: string; tz?: string; profile?: Profile } };

export async function getMe(token: string, userId: string): Promise<Me> {
  const { user } = await slack<UserInfo>("users.info", { user: userId }, token);
  const p = user.profile ?? {};
  return {
    id: user.id,
    name: p.display_name || p.real_name || user.real_name || user.name,
    avatar: p.image_512 ?? p.image_192 ?? null,
    tz: user.tz ?? "UTC",
  };
}

type SearchResponse = { messages: { total: number; paging?: { pages: number }; matches: SlackMatch[] } };

export async function searchPage(token: string, userId: string, q: Range & { page: number }): Promise<SearchPage> {
  const r = await slack<SearchResponse>(
    "search.messages",
    {
      query: `from:<@${userId}> after:${q.after} before:${q.before}`,
      count: 100,
      page: q.page,
      sort: "timestamp",
      sort_dir: "asc",
    },
    token,
  );
  return { total: r.messages.total, pages: r.messages.paging?.pages ?? 1, messages: r.messages.matches.map(toMsg) };
}

export async function searchFiltered(token: string, userId: string, filter: string, page: number): Promise<SearchPage> {
  const r = await slack<SearchResponse>(
    "search.messages",
    { query: `from:<@${userId}> ${filter}`, count: 100, page, sort: "timestamp", sort_dir: "asc" },
    token,
  );
  return { total: r.messages.total, pages: r.messages.paging?.pages ?? 1, messages: r.messages.matches.map(toMsg) };
}

type ReactionsResponse = { items: SlackReactionItem[]; response_metadata?: { next_cursor?: string } };

export async function reactionsPage(token: string, userId: string, cursor?: string): Promise<ReactionPage> {
  const r = await slack<ReactionsResponse>("reactions.list", { full: true, limit: 200, cursor }, token).catch((e) => {
    if (cursor && e instanceof SlackError && e.code === "invalid_cursor") {
      log("slack.cursor_rejected", { method: "reactions.list", user: userId });
      return null;
    }
    throw e;
  });
  if (!r) return { items: [], cutShort: true };
  return {
    items: r.items.map((i) => toReacted(i, userId)).filter((x) => x !== null),
    next: r.response_metadata?.next_cursor || undefined,
  };
}

export async function reactedPage(
  token: string,
  userId: string,
  emoji: string,
  q: Range,
  page: number,
): Promise<ReactedPage> {
  const r = await slack<SearchResponse>(
    "search.messages",
    {
      query: `from:<@${userId}> has::${emoji}: after:${q.after} before:${q.before}`,
      count: 100,
      page,
      sort: "timestamp",
      sort_dir: "desc",
    },
    token,
  );
  return {
    total: r.messages.total,
    pages: r.messages.paging?.pages ?? 1,
    candidates: r.messages.matches.map((m) => toCandidate(m, emoji)),
  };
}

export async function searchTotal(token: string, userId: string, filter: string): Promise<number> {
  const r = await slack<SearchResponse>(
    "search.messages",
    { query: `from:<@${userId}> ${filter}`.trim(), count: 1 },
    token,
  );
  return r.messages.total;
}

export async function firstEver(token: string, userId: string): Promise<number | null> {
  const r = await slack<SearchResponse>(
    "search.messages",
    { query: `from:<@${userId}>`, count: 1, sort: "timestamp", sort_dir: "asc" },
    token,
  );
  const m = r.messages.matches[0];
  return m ? Number(m.ts) : null;
}

type ReactionsGet = { message?: { reactions?: { name: string; count: number }[] } };

export async function reactionCount(token: string, c: Candidate, emoji: string): Promise<number> {
  const r = await slack<ReactionsGet>(
    "reactions.get",
    { channel: c.channelId, timestamp: c.rawTs, full: true },
    token,
  ).catch((e) => {
    // deleted since, or in a conversation we can no longer see
    if (e instanceof SlackError && ["message_not_found", "channel_not_found", "not_in_channel"].includes(e.code))
      return {} as ReactionsGet;
    throw e;
  });
  return r.message?.reactions?.find((x) => x.name === emoji)?.count ?? 0;
}

import { FatalError, getStepMetadata, RetryableError } from "workflow";
import type { Range } from "@/lib/collect";
import { serverConfig } from "@/lib/config";
import { seal, unseal } from "@/lib/crypto";
import { log } from "@/lib/log";
import { slack, SlackError } from "@/lib/slack";
import { channelInfo, emojiImages, hackatime, memberOf } from "@/lib/outside";
import { unicodeEmoji } from "@/lib/emoji";
import { firstEver, getMe, reactedPage, reactionCount, reactionsPage, searchPage, searchTotal } from "@/lib/slack-api";
import { record } from "@/lib/board";
import { computeStats, type Stats } from "@/lib/stats";
import { keys, readJson, remove, writeJson } from "@/lib/store";
import { emojiIn } from "@/lib/text";
import { DOWNVOTE, UPVOTE } from "@/lib/votes";
import type { Candidate, Dataset } from "@/lib/types";

export type Result = { stats: Stats; urls: Record<string, string>; at: number };
type Grant = { token: string; userId: string };

async function open(sealed: string): Promise<Grant> {
  const g = await unseal<Grant>(sealed, serverConfig().sessionSecret);
  if (!g) throw new FatalError("could not open the sealed token");
  return g;
}

const brief = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

// logs the failure with the step id and attempt, which the workflow's own error data loses once retention deletes it
async function call<T>(method: string, user: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const { stepId, attempt, maxAttempts } = getStepMetadata();
    const at = { method, user, stepId, attempt, maxAttempts };
    if (e instanceof SlackError)
      log("slack.error", { ...at, code: e.code, status: e.status, retryAfter: e.retryAfter });
    else log("step.error", { ...at, error: brief(e) });
    if (e instanceof SlackError && e.status === 429)
      throw new RetryableError("slack rate limit", { retryAfter: (e.retryAfter ?? 30) * 1000 });
    if (e instanceof SlackError && (e.status === 401 || e.code === "missing_scope"))
      throw new FatalError(`slack rejected the token: ${e.code}`);
    throw e;
  }
}

const withGrant = async <T>(method: string, sealed: string, fn: (g: Grant) => Promise<T>) => {
  const g = await open(sealed);
  return call(method, g.userId, () => fn(g));
};

export async function fetchMe(sealed: string) {
  "use step";
  return withGrant("users.info", sealed, (g) => getMe(g.token, g.userId));
}

export async function fetchSearch(sealed: string, q: Range & { page: number }) {
  "use step";
  return withGrant("search.messages", sealed, (g) => searchPage(g.token, g.userId, q));
}

export async function fetchReactions(sealed: string, cursor?: string) {
  "use step";
  return withGrant("reactions.list", sealed, (g) => reactionsPage(g.token, g.userId, cursor));
}

export async function fetchReacted(sealed: string, emoji: string, q: Range, page: number) {
  "use step";
  return withGrant("search.messages:reacted", sealed, (g) => reactedPage(g.token, g.userId, emoji, q, page));
}

export async function fetchTotal(sealed: string, filter: string) {
  "use step";
  return withGrant("search.messages:total", sealed, (g) => searchTotal(g.token, g.userId, filter));
}

export async function fetchFirstEver(sealed: string) {
  "use step";
  return withGrant("search.messages:first", sealed, (g) => firstEver(g.token, g.userId));
}

// these two are other people's services, so a bad day there just drops the slide
export async function fetchMemberOf(userId: string) {
  "use step";
  return memberOf(userId).catch(() => null);
}

export async function fetchHackatime(userId: string, year: number) {
  "use step";
  return hackatime(userId, year).catch(() => null);
}

export async function fetchCount(sealed: string, c: Candidate, emoji: string) {
  "use step";
  return withGrant("reactions.get", sealed, (g) => reactionCount(g.token, c, emoji));
}

export async function finish(sealed: string, data: Dataset, now: number) {
  "use step";
  const g = await open(sealed);
  try {
    return await save(g, data, now);
  } catch (e) {
    const { stepId, attempt, maxAttempts } = getStepMetadata();
    log("step.error", { method: "finish", user: g.userId, stepId, attempt, maxAttempts, error: brief(e) });
    throw e;
  }
}

async function save(g: Grant, data: Dataset, now: number) {
  const stats = computeStats(data, new Date(now));
  const voted = [stats.votes.up && UPVOTE, stats.votes.down && DOWNVOTE].filter((x): x is string => !!x);
  const floated = [...stats.snippets, ...stats.channelSnippets].flatMap((x) => emojiIn(x.text));
  const names = [
    ...new Set([...[...stats.topEmoji, ...stats.topReactions].map((e) => e.name.split("::")[0]), ...voted, ...floated]),
  ];
  const urls = await emojiImages(names.filter((n) => !unicodeEmoji(n)));
  const ids = new Map(
    [
      ...(data.memberOf ?? []),
      ...data.strata
        .flatMap((x) => x.messages)
        .filter((m) => m.kind === "public")
        .map((m) => ({ id: m.channelId, name: m.channelName })),
    ].map((c) => [c.name, c.id]),
  );
  const top = stats.topChannels.map((c) => ids.get(c.name)).filter((id): id is string => !!id);
  stats.channelInfo = Object.fromEntries((await channelInfo(top, g.userId).catch(() => [])).map((c) => [c.name, c]));
  await writeJson(keys.result(g.userId), { stats, urls, at: now } satisfies Result);
  if (stats.total > 0) await record(g.userId, stats).catch(() => {});
  await remove(keys.failure(g.userId));
}

export async function recordFailure(userId: string, message: string, now: number) {
  "use step";
  await writeJson(keys.failure(userId), { message, at: now });
}

export async function botToken(): Promise<string | null> {
  if (process.env.SLACK_BOT_TOKEN) return process.env.SLACK_BOT_TOKEN;
  const stored = await readJson<{ sealed: string }>(keys.bot);
  if (!stored) return null;
  return (await unseal<{ token: string }>(stored.sealed, serverConfig().sessionSecret))?.token ?? null;
}

export async function saveBotToken(token: string) {
  await writeJson(keys.bot, { sealed: await seal({ token }, serverConfig().sessionSecret) });
}

export async function notify(userId: string, origin: string, year: number) {
  "use step";
  const token = await botToken();
  if (!token) return { sent: false };
  await call("chat.postMessage", userId, () =>
    slack(
      "chat.postMessage",
      {
        channel: userId,
        text: `Your ${year} on the Hack Club Slack is ready: <${origin}/wrapped|open your Slack Wrapped>`,
        unfurl_links: false,
      },
      token,
    ),
  );
  return { sent: true };
}

import { getHookByToken, getRun, start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { buildWrapped } from "@/workflows/wrapped";
import type { Result } from "@/workflows/steps";
import type { Stats } from "./stats";
import { serverConfig, YEAR } from "./config";
import { seal } from "./crypto";
import type { Session } from "./session";
import { keys, readJson, remove } from "./store";

export type JobState =
  | { state: "ready"; result: Result }
  | { state: "running"; since: number }
  | { state: "failed"; message: string }
  | { state: "idle" };

const hookToken = (uid: string) => `wrapped-${YEAR}-${uid}`;

async function activeRun(uid: string): Promise<{ since: number } | null> {
  try {
    const hook = await getHookByToken(hookToken(uid));
    const run = getRun(hook.runId);
    const status = await run.status;
    if (status === "pending" || status === "running") return { since: (await run.createdAt).getTime() };
  } catch {}
  return null;
}

export async function jobState(uid: string): Promise<JobState> {
  const result = await readStoredResult(uid);
  if (result) return { state: "ready", result };
  const run = await activeRun(uid);
  if (run) return { state: "running", since: run.since };
  const failure = await readJson<{ message: string }>(keys.failure(uid));
  if (failure) return { state: "failed", message: failure.message };
  return { state: "idle" };
}

// at most one run per user: the hook token makes a second start a no-op
export async function startJob(s: Session, origin: string, opts: { fresh?: boolean } = {}) {
  if (opts.fresh) await remove(keys.result(s.userId));
  await remove(keys.failure(s.userId));
  const sealed = await seal({ token: s.token, userId: s.userId }, serverConfig().sessionSecret);
  try {
    await start(buildWrapped, [sealed, s.userId, origin, YEAR, s.app ?? 0], {
      experimental_hook: { token: hookToken(s.userId) },
      experimental_retention: 0,
    });
  } catch (e) {
    if (!HookConflictError.is(e)) throw e;
  }
}

// dpl_DN33tDcfRzwWTh2V9LMushkVfsj3 went live then; before it, top channels could only ever be public
const PRIVATE_CHANNELS_SINCE = Date.parse("2026-12-03T03:39:43Z");

// results saved before votes and facts existed lack them
export async function readStoredResult(uid: string): Promise<Result | null> {
  const r = await readJson<Result>(keys.result(uid));
  if (!r) return null;
  r.stats.votes ??= { up: null, down: null };
  r.stats.more ??= {
    lastYear: null,
    memberSince: null,
    reactedShare: null,
    pinned: null,
    votesPending: null,
    memberOf: null,
    lurking: null,
    hackatime: null,
  };
  const h = r.stats.more.hackatime;
  if (h) {
    h.languages = h.languages.map((l) => (typeof l === "string" ? { name: l, hours: 0 } : l));
    h.projects ??= [];
    h.projectCount ??= 0;
  }
  r.stats.swears ??= null;
  const snip = (xs: unknown[] | undefined) =>
    (xs ?? []).map((x) => (typeof x === "string" ? { text: x, link: null } : x)) as Stats["snippets"];
  r.stats.snippets = snip(r.stats.snippets);
  r.stats.channelSnippets = snip(r.stats.channelSnippets);
  r.stats.topChannelsExact ??= r.stats.complete;
  if (r.at < PRIVATE_CHANNELS_SINCE) r.stats.topChannels = r.stats.topChannels.map((c) => ({ ...c, public: true }));
  r.stats.channelInfo ??= {};
  r.stats.facts ??= { questions: 0, links: 0, people: 0, longest: r.stats.longest?.words ?? 0 };
  return r;
}

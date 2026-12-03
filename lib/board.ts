import type { Stats } from "./stats";
import type { Result } from "@/workflows/steps";
import { keys, listKeys, readJson, removeMany, writeJson } from "./store";

// everyone's scores live in blob pathnames (board/<year>/<uid>/<messages>-<streak>-<upvotes>) so one list call reads the whole board
export const METRICS = ["messages", "streak", "upvotes"] as const;
export type Metric = (typeof METRICS)[number];
export type Rank = { rank: number; of: number };
export type Ranks = Partial<Record<Metric, Rank>>;
type Scores = Partial<Record<Metric, number>>;

export function scoresOf(s: Stats): Scores {
  return {
    messages: s.total || undefined,
    streak: s.longestStreak ?? undefined,
    upvotes: s.votes.up?.count,
  };
}

const encode = (sc: Scores) => METRICS.map((m) => sc[m] ?? "x").join("-");

function decode(path: string): { uid: string; scores: Scores } | null {
  const m = /^board\/\d+\/([A-Z0-9]+)\/([\dx]+-[\dx]+-[\dx]+)$/.exec(path);
  if (!m) return null;
  const parts = m[2].split("-");
  const scores: Scores = {};
  METRICS.forEach((k, i) => parts[i] !== "x" && (scores[k] = Number(parts[i])));
  return { uid: m[1], scores };
}

export async function record(uid: string, s: Stats) {
  const mine = `${keys.board}${uid}/`;
  await removeMany(await listKeys(mine));
  await writeJson(mine + encode(scoresOf(s)), 1);
}

let cached: { at: number; board: Map<string, Scores> } | null = null;

async function board(): Promise<Map<string, Scores>> {
  if (cached && Date.now() - cached.at < 60_000) return cached.board;
  const b = new Map<string, Scores>();
  for (const p of await listKeys(keys.board)) {
    const e = decode(p);
    if (e) b.set(e.uid, e.scores);
  }
  cached = { at: Date.now(), board: b };
  return b;
}

export async function wrappedCount(): Promise<number> {
  return (await board().catch(() => new Map())).size;
}

export function rank(b: Map<string, Scores>, uid: string, mine: Scores): Ranks {
  const out: Ranks = {};
  for (const m of METRICS) {
    const score = mine[m];
    if (score === undefined) continue;
    let ahead = 0;
    let of = 0;
    for (const [id, sc] of b) {
      if (id === uid || sc[m] === undefined) continue;
      of++;
      if (sc[m]! > score) ahead++;
    }
    out[m] = { rank: ahead + 1, of: of + 1 };
  }
  return out;
}

export async function ranksFor(uid: string, s: Stats): Promise<Ranks> {
  return rank(await board().catch(() => new Map()), uid, scoresOf(s));
}

export type Row = { rank: number; name: string; avatar: string | null; score: number; you: boolean };

// the people either side of you on the messages board, so the slide shows your corner of it
export async function nearby(uid: string, s: Stats, span = 2): Promise<Row[]> {
  const mine = scoresOf(s).messages;
  if (mine === undefined) return [];
  const b = new Map(await board().catch(() => new Map<string, Scores>()));
  b.set(uid, { messages: mine });
  const sorted = [...b]
    .flatMap(([id, sc]) => (sc.messages === undefined ? [] : [{ id, score: sc.messages }]))
    .sort((a, c) => c.score - a.score || a.id.localeCompare(c.id));
  const size = span * 2 + 1;
  const start = Math.max(0, Math.min(sorted.findIndex((x) => x.id === uid) - span, sorted.length - size));
  return Promise.all(
    sorted.slice(start, start + size).map(async (x) => {
      const who = x.id === uid ? s.user : (await readJson<Result>(keys.result(x.id)).catch(() => null))?.stats.user;
      return {
        rank: sorted.findIndex((y) => y.score === x.score) + 1,
        name: who?.name ?? "Someone",
        avatar: who?.avatar ?? null,
        score: x.score,
        you: x.id === uid,
      };
    }),
  );
}

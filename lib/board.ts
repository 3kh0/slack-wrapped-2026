import type { Stats } from "./stats";
import { keys, listKeys, removeMany, writeJson } from "./store";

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

import type { Range } from "./collect";
import type { Kind, Msg } from "./types";

// search stops serving pages past this one
const MAX_PAGE = 100;

export type Row = Pick<Msg, "ts" | "channelId" | "channelName" | "kind" | "peer">;
export type RowPage = { pages: number; messages: Row[] };

export type MessageTally = {
  // channel name -> messages, for public and private channels
  channels: Record<string, number>;
  kinds: Record<string, Kind>;
  // other person's user id -> dms you sent them
  dms: Record<string, number>;
  // every conversation you posted in, by channel id
  postedIn: string[];
  searches: number;
};

const toDay = (s: string) => Date.parse(`${s}T00:00:00Z`) / 864e5;
const fromDay = (d: number) => new Date(d * 864e5).toISOString().slice(0, 10);

// search has no per-conversation counts, and a sample can't rank hundreds of similar conversations,
// so every message gets paged through: one search per 100 messages
export async function tallyMessages(
  page: (filter: string, page: number) => Promise<RowPage | null>,
  range: Range,
  me: string,
): Promise<MessageTally | null> {
  const t: MessageTally = { channels: {}, kinds: {}, dms: {}, postedIn: [], searches: 0 };
  const seen = new Set<string>();
  const posted = new Set<string>();

  const walk = async (r: Range): Promise<boolean> => {
    const filter = `after:${r.after} before:${r.before}`;
    const first = await page(filter, 1);
    t.searches++;
    if (!first) return false;
    if (first.pages > MAX_PAGE) {
      const a = toDay(r.after);
      const b = toDay(r.before);
      // a single day past 10,000 messages can't be split further
      if (b - a <= 2) return false;
      const mid = Math.floor((a + b) / 2);
      // after: and before: are exclusive, so the halves are (a, mid] and (mid, b)
      return (
        (await walk({ after: r.after, before: fromDay(mid + 1) })) &&
        (await walk({ after: fromDay(mid), before: r.before }))
      );
    }
    for (let p = 1; p <= first.pages; p++) {
      const res = p === 1 ? first : await page(filter, p);
      if (p > 1) t.searches++;
      if (!res) return false;
      for (const m of res.messages) {
        const key = `${m.channelId}:${m.ts}`;
        if (seen.has(key)) continue;
        seen.add(key);
        posted.add(m.channelId);
        if (m.channelName) {
          t.channels[m.channelName] = (t.channels[m.channelName] ?? 0) + 1;
          t.kinds[m.channelName] = m.kind;
        } else if (m.kind === "dm" && m.peer && m.peer !== me) t.dms[m.peer] = (t.dms[m.peer] ?? 0) + 1;
      }
    }
    return true;
  };

  if (!(await walk(range))) return null;
  t.postedIn = [...posted];
  return t;
}

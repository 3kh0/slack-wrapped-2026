import type { ChannelInfo, Hackatime } from "./types";

const SLACKSCAN = () => process.env.SLACKSCAN_URL ?? "https://slackscan.3kh0.net";
const HACKATIME = () => process.env.HACKATIME_URL ?? "https://hackatime.hackclub.com";

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}

type ScanUser = { channels: { channel_id: string; channel_name: string; is_private: boolean }[] };

// slackscan indexes channel membership and honours its own opt-outs; private channels never leave here
export async function memberOf(uid: string): Promise<{ id: string; name: string }[] | null> {
  const r = await getJson<ScanUser>(`${SLACKSCAN()}/users/${encodeURIComponent(uid)}/channels`);
  if (!r?.channels?.length) return null;
  return r.channels.filter((c) => !c.is_private).map((c) => ({ id: c.channel_id, name: c.channel_name }));
}

type HackatimeStats = {
  data?: {
    total_seconds?: number;
    is_coding_activity_visible?: boolean;
    languages?: { name: string; total_seconds: number }[];
    projects?: { name: string; total_seconds: number }[];
  };
};

const NOT_LANGUAGES = new Set(["Other", "Unknown", "Text", "Markdown", "JSON", "YAML"]);

// the public stats endpoint takes a slack id and respects each user's visibility setting
export async function hackatime(uid: string, year: number): Promise<Hackatime | null> {
  const r = await getJson<HackatimeStats>(
    `${HACKATIME()}/api/v1/users/${encodeURIComponent(uid)}/stats?start_date=${year}-01-01&end_date=${year + 1}-01-01&features=languages,projects`,
  );
  const d = r?.data;
  if (!d || d.is_coding_activity_visible === false || !d.total_seconds || d.total_seconds < 3600) return null;
  const languages = (d.languages ?? [])
    .filter((l) => !NOT_LANGUAGES.has(l.name))
    .slice(0, 8)
    .map((l) => ({ name: l.name, seconds: l.total_seconds }));
  const projects = (d.projects ?? []).filter((p) => p.name !== "Other");
  return {
    seconds: d.total_seconds,
    languages,
    projects: projects.slice(0, 5).map((p) => ({ name: p.name, seconds: p.total_seconds })),
    projectCount: projects.length,
  };
}

const CACHET = () => process.env.CACHET_URL ?? "https://cachet.hackclub.com";
const FLARON = () => process.env.FLARON_URL ?? "https://flaron.halceon.dev";

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return out;
}

type CachetEmoji = { name: string; alias: string | null; imageUrl: string | null };

// cachet mirrors the workspace's custom emoji, so no slack token or emoji.list call is needed
export async function emojiImages(names: string[], onMiss?: (e: unknown) => void): Promise<Record<string, string>> {
  const found = await pool(names, 8, async (name) => {
    const e = await getJson<CachetEmoji>(`${CACHET()}/emojis/${encodeURIComponent(name)}`).catch((err) => {
      onMiss?.(err);
      return null;
    });
    return [name, e?.imageUrl] as const;
  });
  return Object.fromEntries(found.filter((e): e is readonly [string, string] => Boolean(e[1])));
}

type CachetUser = { displayName: string; realName: string; imageUrl: string | null };

// a user cachet hasn't fetched yet comes back 202 as a placeholder named "Unknown", so that counts as a miss
export async function person(uid: string): Promise<{ name: string; avatar: string | null }> {
  const res = await fetch(`${CACHET()}/users/${encodeURIComponent(uid)}`, {
    signal: AbortSignal.timeout(10_000),
    headers: { accept: "application/json" },
  });
  if (res.status !== 200) throw new Error(`cachet answered ${res.status}`);
  const u = (await res.json()) as CachetUser;
  const name = u.displayName || u.realName;
  if (!name) throw new Error("cachet has no name");
  return { name, avatar: u.imageUrl ?? null };
}

type FlaronChannel = {
  id: string;
  name: string;
  counts?: { total?: number; bots?: number };
  creator?: string;
  created?: number;
  is_archived?: boolean;
};

export async function channelInfo(ids: string[], uid: string, onMiss?: (e: unknown) => void): Promise<ChannelInfo[]> {
  const found = await pool(ids, 5, (id) =>
    getJson<FlaronChannel>(`${FLARON()}/channel/${encodeURIComponent(id)}`).catch((err) => {
      onMiss?.(err);
      return null;
    }),
  );
  return found
    .filter((c): c is FlaronChannel => !!c?.name && !!c.created)
    .map((c) => ({
      name: c.name,
      members: Math.max(0, (c.counts?.total ?? 0) - (c.counts?.bots ?? 0)),
      created: c.created!,
      yours: c.creator === uid,
    }));
}

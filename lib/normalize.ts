import type { Candidate, Kind, Msg, Reacted } from "./types";

export type SlackMatch = {
  ts: string;
  text?: string;
  type?: string;
  permalink?: string;
  channel?: {
    id?: string;
    name?: string;
    is_im?: boolean;
    is_mpim?: boolean;
    is_private?: boolean;
    is_group?: boolean;
  };
};

export function kindOf(m: SlackMatch): Kind {
  const c = m.channel ?? {};
  if (c.is_im || m.type === "im") return "dm";
  if (c.is_mpim || c.name?.startsWith("mpdm-")) return "group";
  if (c.is_private || c.is_group || m.type === "group") return "private";
  return "public";
}

export function toMsg(m: SlackMatch): Msg {
  const kind = kindOf(m);
  const threadTs = m.permalink ? new URL(m.permalink).searchParams.get("thread_ts") : null;
  const thread = threadTs !== null && threadTs !== m.ts;
  return {
    ts: Number(m.ts),
    text: m.text ?? "",
    channelId: m.channel?.id ?? "",
    // dm channel names are the other person's user id, which we never show
    channelName: kind === "public" || kind === "private" ? (m.channel?.name ?? "") : "",
    kind,
    thread,
    ...(thread ? { parent: Number(threadTs) } : {}),
    ...(kind === "dm" && m.channel?.name ? { peer: m.channel.name } : {}),
  };
}

export function toCandidate(
  m: SlackMatch & { reactions?: { name: string; count?: number }[] },
  emoji: string,
): Candidate {
  const msg = toMsg(m);
  const r = m.reactions?.find((x) => x.name === emoji);
  return {
    ts: msg.ts,
    rawTs: m.ts,
    text: msg.kind === "public" ? msg.text : "",
    channelId: msg.channelId,
    channelName: msg.channelName,
    kind: msg.kind,
    // a permalink only opens for people who can already see the message
    permalink: m.permalink ?? null,
    count: m.reactions ? (r?.count ?? 0) : null,
  };
}

export type SlackReactionItem = {
  type: string;
  message?: { ts: string; reactions?: { name: string; users?: string[] }[] };
};

export function toReacted(item: SlackReactionItem, userId: string): Reacted | null {
  if (item.type !== "message" || !item.message) return null;
  const names = (item.message.reactions ?? []).filter((r) => r.users?.includes(userId)).map((r) => r.name);
  return names.length ? { ts: Number(item.message.ts), names } : null;
}

import type { Rank } from "./board";
import { publicTop, type Stats } from "./stats";

export type ShareCard = {
  // v1 cards picked their channel before visibility was tracked, so they get checked when read
  v: 1 | 2;
  uid: string;
  name: string;
  avatar: string | null;
  year: number;
  total: number;
  topChannel: string | null;
  channelCount: number;
  peakHour: number;
  busiestMonth: number;
  threadShare: number;
  emoji: { name: string; url: string | null } | null;
  rank?: Rank | null;
};

export function toShareCard(s: Stats, emojiUrls: Record<string, string>): ShareCard {
  const e = s.topEmoji[0] ?? s.topReactions[0];
  return {
    v: 2,
    uid: s.user.id,
    name: s.user.name,
    avatar: s.user.avatar,
    year: s.year,
    total: s.total,
    topChannel: publicTop(s),
    channelCount: s.channelCount,
    peakHour: s.peakHour,
    busiestMonth: s.busiestMonth,
    threadShare: Math.round(s.threadShare * 100) / 100,
    emoji: e ? { name: e.name, url: emojiUrls[e.name] ?? null } : null,
  };
}

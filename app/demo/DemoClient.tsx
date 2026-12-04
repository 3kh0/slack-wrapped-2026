"use client";

import { useMemo } from "react";
import { Story, SummaryBody } from "@/components/Story";
import { YEAR } from "@/lib/config";
import { demoDataset } from "@/lib/fixture";
import { computeStats } from "@/lib/stats";

const NOW = new Date(Date.UTC(YEAR, 11, 31));
const URLS = Object.fromEntries(
  ["upvote", "downvote", "yay"].map((n) => [n, `https://cachet.hackclub.com/emojis/${n}/r`]),
);
const NEARBY = [
  { rank: 36, name: "Orpheus", score: 9120, you: false },
  { rank: 37, name: "Heidi", score: 9040, you: false },
  { rank: 38, name: "You", score: 8890, you: true },
  { rank: 39, name: "Fiona", score: 8412, you: false },
  { rank: 40, name: "Dino", score: 8300, you: false },
].map((r) => ({ ...r, avatar: "https://assets.hackclub.com/icon-square.svg" }));
const RANKS = { messages: { rank: 38, of: 412 }, streak: { rank: 12, of: 412 }, upvotes: { rank: 21, of: 167 } };

export function DemoClient() {
  const stats = useMemo(() => {
    const s = computeStats(demoDataset(YEAR), NOW);
    s.user.avatar = "https://assets.hackclub.com/icon-square.svg";
    if (s.favorite) Object.assign(s.favorite, { name: "Heidi", avatar: "https://assets.hackclub.com/icon-square.svg" });
    const names: Record<string, string> = { U0ZRL: "Zach", U0FIONA: "Fiona", U0DINO: "Dino", U0CHEN: "Chen" };
    s.closeBehind = s.closeBehind?.map((x) => ({
      ...x,
      name: names[x.id],
      avatar: "https://assets.hackclub.com/icon-square.svg",
    }));
    const [home, second] = s.topChannels;
    s.channelInfo = Object.fromEntries(
      [
        home && [home.name, { name: home.name, members: 4210, created: 1609459200, yours: false }],
        second && [second.name, { name: second.name, members: 380, created: 1693526400, yours: true }],
      ].filter((x) => !!x),
    );
    return s;
  }, []);
  const summary = useMemo(
    () => (
      <SummaryBody s={stats} urls={URLS}>
        <p className="note">This is an example with made-up messages.</p>
        <div className="actions">
          <a className="btn" href="/api/auth/slack">
            Sign in to see yours
          </a>
        </div>
      </SummaryBody>
    ),
    [stats],
  );
  return <Story stats={stats} urls={URLS} ranks={RANKS} nearby={NEARBY} summary={summary} />;
}

import type { Dataset, Kind, Msg } from "./types";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const CHANNELS: [string, string, Kind, number][] = [
  ["C01", "lounge", "public", 30],
  ["C02", "ship", "public", 14],
  ["C03", "scrapbook", "public", 10],
  ["C04", "hardware", "public", 8],
  ["C05", "code", "public", 7],
  ["C06", "counttoamillion", "public", 5],
  ["C07", "summer-of-making", "public", 4],
  ["D01", "", "dm", 6],
  ["D02", "", "dm", 3],
  ["D03", "", "dm", 2],
  ["D04", "", "dm", 1.2],
  ["D05", "", "dm", 0.8],
  ["G01", "", "group", 5],
  ["P01", "", "private", 5],
];

// who each demo dm is with
const PEERS: Record<string, string> = { D01: "U0HEIDI", D02: "U0ZRL", D03: "U0MSW", D04: "U0FIONA", D05: "U0DINO" };

const LINES = [
  "just shipped the new pcb :tada: it actually boots",
  "lol the soldering iron won this round :skull:",
  "anyone around for a quick code review on my rust parser?",
  "this is so cool :fire::fire:",
  "pushed a fix, the build is green now :white_check_mark:",
  "the keyboard firmware finally works with the oled",
  "gm :sunny: <@U0HEIDI|heidi> <@U0ZRL|zrl> who's hacking today?",
  "ok the pcb arrived and it's beautiful :heart_eyes:",
  "my rust parser is now faster than the python one :rocket:",
  "late night debugging the keyboard again :zzz:",
  "yay :yay: the demo works",
  "check out my scrapbook update, the case is printed <https://scrapbook.hackclub.com/orpheus>",
];

export function demoDataset(year = 2026, seed = 7): Dataset {
  const r = rng(seed);
  const weightTotal = CHANNELS.reduce((a, c) => a + c[3], 0);
  const pick = () => {
    let x = r() * weightTotal;
    for (const c of CHANNELS) if ((x -= c[3]) < 0) return c;
    return CHANNELS[0];
  };
  const messages: Msg[] = [];
  const monthWeights = [4, 5, 6, 6, 7, 10, 14, 12, 8, 7, 9, 3];
  for (let m = 0; m < 12; m++) {
    for (let k = 0; k < monthWeights[m] * 9; k++) {
      const d = 1 + Math.floor(r() * 28);
      // skew toward late evenings so the demo skews night owl
      const h = [22, 23, 0, 1, 2, 3, 20, 21, 14, 16, 10, 1][Math.floor(r() * 12)];
      const ts = Date.UTC(year, m, d, h + 5, Math.floor(r() * 60)) / 1000;
      const [channelId, channelName, kind] = pick();
      messages.push({
        ts,
        text: LINES[Math.floor(r() * LINES.length)],
        channelId,
        channelName,
        kind,
        thread: r() < 0.55,
        ...(kind === "dm" ? { peer: PEERS[channelId] } : {}),
      });
    }
  }
  messages.sort((a, b) => a.ts - b.ts);
  return {
    year,
    me: { id: "U0DEMO", name: "Orpheus", avatar: null, tz: "America/New_York" },
    strata: [{ label: String(year), total: messages.length, messages }],
    complete: true,
    reactions: Array.from({ length: 400 }, (_, i) => ({
      ts: Date.UTC(year, i % 12, 3) / 1000,
      names: [["upvote", "heart", "fire", "yay", "+1"][Math.floor(r() * 5) % (i % 3 ? 5 : 2)]],
    })),
    reactionsComplete: true,
    votes: {
      up: {
        total: 41,
        checked: 12,
        best: {
          ts: Date.UTC(year, 6, 14, 2, 12) / 1000,
          rawTs: "",
          text: "just shipped the new pcb :tada: it actually boots",
          channelId: "C02",
          channelName: "ship",
          kind: "public",
          permalink: null,
          count: 23,
        },
      },
      down: {
        total: 4,
        checked: 4,
        best: {
          ts: Date.UTC(year, 2, 3, 4, 40) / 1000,
          rawTs: "",
          text: "hot take: tabs are better than spaces",
          channelId: "C01",
          channelName: "lounge",
          kind: "public",
          permalink: null,
          count: 7,
        },
      },
      star: {
        total: 9,
        checked: 9,
        best: {
          ts: Date.UTC(year, 9, 21, 16, 5) / 1000,
          rawTs: "",
          text: "wrote up everything i learned about reflow soldering in one place, hope it helps someone",
          channelId: "C02",
          channelName: "ship",
          kind: "public",
          permalink: null,
          count: 8,
        },
      },
      countsFromSearch: false,
    },
    extras: { lastYear: 604, firstEver: Date.UTC(2021, 2, 14, 18) / 1000, reacted: 512, pinned: 3, links: 148 },
    memberOf: [
      ...CHANNELS.filter((c) => c[2] === "public").map(([id, name]) => ({ id, name })),
      ...[
        "welcome",
        "announcements",
        "happenings",
        "meta",
        "hq",
        "neighbourhood",
        "arcade",
        "high-seas",
        "jams",
        "music",
        "cdn",
        "bin",
        "lgbtq",
        "memes",
        "politics",
        "linux",
        "rust",
        "design",
        "photography",
        "3d-printing",
      ].map((name, i) => ({ id: `CX${i}`, name })),
    ],
    hackatime: {
      seconds: 312 * 3600 + 1200,
      languages: [
        { name: "Rust", seconds: 141 * 3600 },
        { name: "TypeScript", seconds: 96 * 3600 },
        { name: "C", seconds: 38 * 3600 },
        { name: "Python", seconds: 19 * 3600 },
        { name: "Bash", seconds: 9 * 3600 },
        { name: "Lua", seconds: 3 * 3600 },
      ],
      projects: [
        { name: "slack-wrapped", seconds: 118 * 3600 },
        { name: "dotfiles", seconds: 64 * 3600 },
        { name: "kernel-from-scratch", seconds: 52 * 3600 },
      ],
      projectCount: 14,
    },
  };
}

import { experimental_rateLimit, setAttributes } from "workflow";
import { collect, yearRange, type Api } from "@/lib/collect";
import { countChannels } from "@/lib/channels";
import { tallyMessages, type MessageTally } from "@/lib/tally";
import { failed } from "@/lib/log";
import type { Dataset } from "@/lib/types";
import { countVotes, scanVotes, type VoteApi } from "@/lib/votes";
import {
  fetchCount,
  fetchFiltered,
  fetchFirstEver,
  fetchHackatime,
  fetchMe,
  fetchMemberOf,
  fetchReacted,
  fetchReactions,
  fetchRows,
  fetchSearch,
  fetchTotal,
  finish,
  notify,
  recordFailure,
} from "./steps";

// slack's tier 2 is "20+ per minute" and tier 3 "50+", per method per app, shared by everyone whose token came from that app, so stay a little under
const slot = (key: string, app: number, tier: 2 | 3 = 2) =>
  experimental_rateLimit({
    key: `${key}:${app}`,
    limit: Number(tier === 2 ? (process.env.SLACK_TIER2_PER_MINUTE ?? 25) : (process.env.SLACK_TIER3_PER_MINUTE ?? 70)),
    period: "1m",
  });

// waits for a slot under the key, then runs the call
const gated = async <T>(key: string, app: number, tier: 2 | 3, fn: () => Promise<T>) => (
  await slot(key, app, tier),
  fn()
);

export async function buildWrapped(sealed: string, userId: string, origin: string, year: number, app = 0) {
  "use workflow";
  const range = yearRange(year);
  // attributes outlive the run's retention-0 event log, so they are what is left to debug with
  let phase = "start";
  const at = async (p: string) => {
    phase = p;
    await setAttributes({ phase: p });
  };
  await setAttributes({ app: String(app), year: String(year), user: userId });
  const votes: VoteApi = {
    reacted: (emoji, r, page) => gated("slack-search", app, 2, () => fetchReacted(sealed, emoji, r, page)),
    count: (c, emoji) => gated("slack-reactions-get", app, 3, () => fetchCount(sealed, c, emoji)),
  };
  // optional lookups come back null on failure and leave a <key>From attribute, since the run still completes without them
  const soft = <T>(key: string, p: Promise<T>) =>
    p.catch(async (e) => (await setAttributes({ [`${key}From`]: failed(e) }), null));
  const total = (key: string, filter: string) =>
    gated("slack-search", app, 2, () => soft(key, fetchTotal(sealed, filter)));

  let data: Dataset;
  let scan: Awaited<ReturnType<typeof scanVotes>> | null = null;
  try {
    const api: Api = {
      me: () => fetchMe(sealed),
      search: (q) => gated("slack-search", app, 2, () => fetchSearch(sealed, q)),
      reactions: (cursor) => gated("slack-reactions", app, 2, () => fetchReactions(sealed, cursor)),
    };
    await at("collect");
    data = await collect(api, { year, now: new Date() });
    await at("votes-scan");
    // the bonus slides below are optional, so their failures are recorded and skipped
    try {
      scan = await scanVotes(votes, range);
      if (scan.up.total + scan.down.total + scan.star.total > 0)
        data.votesPending = { up: scan.up.total, down: scan.down.total, star: scan.star.total };
    } catch (e) {
      await setAttributes({ votesFrom: failed(e) });
    }
    await at("extras");
    const prev = yearRange(year - 1);
    data.extras = {
      lastYear: await total("lastYear", `after:${prev.after} before:${prev.before}`),
      firstEver: await gated("slack-search", app, 2, () => soft("firstEver", fetchFirstEver(sealed))),
      reacted: await total("reacted", `has:reaction after:${range.after} before:${range.before}`),
      pinned: await total("pinned", `has:pin after:${range.after} before:${range.before}`),
      links: await total("links", `has:link after:${range.after} before:${range.before}`),
    };
    // a complete sample already holds every message
    let tally: MessageTally | null = null;
    if (!data.complete) {
      await at("tally");
      tally = await tallyMessages(
        (filter, page) => gated("slack-search", app, 2, () => soft("tally", fetchRows(sealed, filter, page))),
        range,
        data.me.id,
      );
    }
    if (tally) {
      data.channelTotals = tally.channels;
      data.channelKinds = tally.kinds;
      data.dmTotals = tally.dms;
      data.postedIn = tally.postedIn;
      await setAttributes({ tallySearches: String(tally.searches) });
    } else if (!data.complete) {
      await at("channels");
      const ranked = await countChannels(
        {
          page: (filter, page) =>
            gated("slack-search", app, 2, () => soft("channelPeel", fetchFiltered(sealed, filter, page))),
          total: (filter) => total("channelTotals", filter),
        },
        data,
        range,
      );
      if (ranked) {
        data.channelTotals = ranked.totals;
        data.channelKinds = ranked.kinds;
        data.channelPeels = ranked.peels;
        if (ranked.dms) data.dmTotals = ranked.dms;
      }
    }
    await at("finish");
    data.memberOf = await fetchMemberOf(userId);
    data.hackatime = await fetchHackatime(userId, year);
    await finish(sealed, data, Date.now());
  } catch (e) {
    await setAttributes({ failedAt: phase, error: failed(e) });
    await recordFailure(userId, e instanceof Error ? e.message : String(e), Date.now());
    throw e;
  }
  // the result is saved by now, so a failed DM shouldn't stop the vote slides
  await at("notify");
  let sent = { sent: false };
  try {
    await slot("slack-chat", 0);
    sent = await notify(userId, origin, year);
  } catch (e) {
    await setAttributes({ notifyFrom: failed(e) });
  }

  // finding the most upvoted (and starred) message takes one reactions.get per candidate, so it runs after the DM and fills in later
  if (scan && data.votesPending) {
    await at("votes-count");
    try {
      data.votes = await countVotes(votes, range, scan, Number(process.env.VOTE_MAX_CANDIDATES ?? 200));
      await setAttributes({
        votesFrom: data.votes.countsFromSearch ? "search" : "reactions.get",
        votesChecked: String(data.votes.up.checked + data.votes.down.checked + (data.votes.star?.checked ?? 0)),
      });
    } catch (e) {
      await setAttributes({ votesFrom: failed(e) });
    }
    data.votesPending = undefined;
    await at("votes-finish");
    try {
      await finish(sealed, data, Date.now());
    } catch (e) {
      await setAttributes({ finishFrom: failed(e) });
    }
  }
  await at("done");
  return sent;
}

"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Fit, type Face } from "./Fit";
import { Ribbons } from "./Ribbons";
import { WordCloud } from "./WordCloud";
import { siGithub } from "simple-icons";
import { langIcon } from "@/lib/langs";
import { SONG, SoundToggle, useMusic } from "./Music";
import { unicodeEmoji } from "@/lib/emoji";
import { date, hour, MONTHS, num, pct, WEEKDAYS } from "@/lib/format";
import type { Metric, Ranks, Row } from "@/lib/board";
import type { Snippet, Stats, VoteHighlight } from "@/lib/stats";

const REPO = "https://github.com/3kh0/slack-wrapped-2026";

const yearOf = (unix: number) => new Date(unix * 1000).getUTCFullYear();

type Slide = { id: string; bg: string; fg: string; label: string; body: ReactNode; field?: string };

export function Emoji({ name, urls, big }: { name: string; urls: Record<string, string>; big?: boolean }) {
  const url = urls[name];
  const uni = unicodeEmoji(name);
  const inner = url ? (
    <img src={url} alt={`:${name}:`} className={big ? undefined : "emoji-inline"} />
  ) : uni ? (
    <span role="img" aria-label={`:${name}:`}>
      {uni}
    </span>
  ) : (
    <span>:{name}:</span>
  );
  return big ? <div className="emoji-big">{inner}</div> : inner;
}

function Big({ text, face = "num", max = 0.46 }: { text: string; face?: Face; max?: number }) {
  return <Fit text={text} face={face} max={max} className="hero-number" />;
}

function Bars({ values, labels, peak }: { values: number[]; labels: string[]; peak: number }) {
  const max = Math.max(1, ...values);
  const step = Math.min(70, 840 / values.length);
  return (
    <>
      <div className="bars" aria-hidden="true">
        {values.map((v, i) => (
          <div
            key={i}
            data-peak={i === peak}
            style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * step}ms` } as CSSProperties}
          />
        ))}
      </div>
      <div className="bar-labels" aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </>
  );
}

function Langs({ langs }: { langs: { name: string; hours: number }[] }) {
  const top = Math.max(...langs.map((l) => l.hours), 0.1);
  return (
    <ol className="langs" aria-label="Languages by hours">
      {langs.map((l, i) => {
        const icon = langIcon(l.name);
        return (
          <li key={l.name} style={{ "--share": `${(l.hours / top) * 100}%`, "--i": i } as CSSProperties}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {icon ? (
                <path d={icon.path} />
              ) : (
                <text x="12" y="16.5" textAnchor="middle">
                  {l.name.slice(0, 2)}
                </text>
              )}
            </svg>
            <span>{l.name}</span>
            <span className="n">{l.hours >= 1 ? `${num(Math.round(l.hours))} h` : "<1 h"}</span>
            <i aria-hidden="true" />
          </li>
        );
      })}
    </ol>
  );
}

function Vote({ v, name, urls, verb }: { v: VoteHighlight; name: string; urls: Record<string, string>; verb: string }) {
  const where = v.channel
    ? `in #${v.channel}`
    : v.kind === "dm"
      ? "in a DM"
      : v.kind === "group"
        ? "in a group DM"
        : "somewhere private";
  return (
    <div className="vote">
      <div className="vote-head">
        <Emoji name={urls[name] || unicodeEmoji(name) ? name : name === "upvote" ? "+1" : "-1"} urls={urls} />
        <Fit text={num(v.count)} max={0.3} />
      </div>
      <p className="lede">
        {verb} on {date(v.date)} {where}
        {v.text ? ":" : "."}
      </p>
      {v.text && <blockquote className="quote quote-short">{v.text}</blockquote>}
      <p className="note">
        {v.permalink && (
          <>
            <a href={v.permalink} target="_blank" rel="noreferrer">
              Open in Slack
            </a>
            .{" "}
          </>
        )}
        {v.exhaustive
          ? `${num(v.total)} of your messages got one.`
          : `Picked from ${num(v.total)} of your messages that got one.`}
      </p>
    </div>
  );
}

const RANK_LABEL: Record<Metric, string> = {
  messages: "messages sent",
  streak: "longest streak",
  upvotes: "most upvoted message",
};

const EMOJI_TOKEN = /:([a-z0-9_+'-]+):/g;

// slack text with :emoji: drawn as images or unicode where we can
function Rich({ text, urls }: { text: string; urls: Record<string, string> }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(EMOJI_TOKEN)) {
    const name = m[1];
    const at = m.index ?? 0;
    if (name.startsWith("skin-tone-")) {
      parts.push(text.slice(last, at));
      last = at + m[0].length;
      continue;
    }
    if (!urls[name] && !unicodeEmoji(name)) continue;
    parts.push(text.slice(last, at), <Emoji key={at} name={name} urls={urls} />);
    last = at + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

// rows of your own messages drifting past, alternating direction
function Drift({ lines, urls, rows: count = 6 }: { lines: Snippet[]; urls: Record<string, string>; rows?: number }) {
  if (lines.length < 4) return null;
  const n = Math.min(count, lines.length);
  const rows = Array.from({ length: n }, (_, r) => {
    const row = lines.filter((_, i) => i % n === r);
    // short rows repeat so each track is wide enough to loop without a gap
    return Array.from({ length: Math.max(row.length, 6) }, (_, i) => row[i % row.length]);
  });
  return (
    <div className="drift" aria-hidden="true">
      {rows.map((row, r) => (
        <div
          key={r}
          className="drift-row"
          data-reverse={r % 2 === 1}
          style={{ "--dur": `${row.length * 9 + r * 5}s` } as CSSProperties}
        >
          {[0, 1].map((copy) => (
            <div key={copy} className="drift-track">
              {row.map((t, i) =>
                t.link ? (
                  <a
                    key={i}
                    href={t.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={-1}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <Rich text={t.text} urls={urls} />
                  </a>
                ) : (
                  <span key={i}>
                    <Rich text={t.text} urls={urls} />
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

type Sky = { bg: string; fg: string; field: string; body: "sun" | "moon" };

// the peak-hour card takes the colour of the sky at that hour
function skyAt(h: number): Sky {
  if (h < 5)
    return {
      bg: "linear-gradient(180deg, #0b1440 0%, #2b1b5e 70%, #4a2470 100%)",
      fg: "var(--snow)",
      field: "#2b1b5e",
      body: "moon",
    };
  if (h < 8)
    return {
      bg: "linear-gradient(180deg, #4b3f8f 0%, #f08a8a 60%, #ffc27a 100%)",
      fg: "var(--ink)",
      field: "#f08a8a",
      body: "sun",
    };
  if (h < 12)
    return {
      bg: "linear-gradient(180deg, #7cc8ff 0%, #bfe6ff 65%, #ffe9b0 100%)",
      fg: "var(--ink)",
      field: "#7cc8ff",
      body: "sun",
    };
  if (h < 17)
    return {
      bg: "linear-gradient(180deg, #2f8ff0 0%, #6cc3ff 70%, #b8e7ff 100%)",
      fg: "var(--ink)",
      field: "#2f8ff0",
      body: "sun",
    };
  if (h < 20)
    return {
      bg: "linear-gradient(180deg, #3a2d7a 0%, #d3456f 55%, #ff9a4a 100%)",
      fg: "var(--snow)",
      field: "#d3456f",
      body: "sun",
    };
  return {
    bg: "linear-gradient(180deg, #101a4a 0%, #33307a 70%, #5a3a8f 100%)",
    fg: "var(--snow)",
    field: "#33307a",
    body: "moon",
  };
}

function Celestial({ hour, body }: { hour: number; body: Sky["body"] }) {
  // across the card through the day, highest at noon or midnight
  const t = ((hour + 0.5) % 12) / 12;
  const style = { left: `${8 + t * 76}%`, top: `${30 - Math.sin(t * Math.PI) * 18}%` } as CSSProperties;
  return (
    <div className="sky" aria-hidden="true">
      {body === "moon" &&
        Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, animationDelay: `${(i % 7) * -0.6}s` }}
          />
        ))}
      <div className={body} style={style} />
    </div>
  );
}

// an archimedean spiral of your emoji, small at the centre and growing outward, like the ios emoji wallpaper
function Spiral({ names, urls }: { names: string[]; urls: Record<string, string> }) {
  const usable = names.filter((n) => urls[n] || unicodeEmoji(n));
  if (!usable.length) return null;
  const items = Array.from({ length: 150 }, (_, i) => {
    const theta = 1.2 + i * 0.42;
    const r = theta * 1.05;
    return { x: Math.cos(theta) * r, y: Math.sin(theta) * r, size: 1.6 + r * 0.24, name: usable[i % usable.length] };
  });
  return (
    <div className="spiral" aria-hidden="true">
      <div className="spiral-spin">
        {items.map((p, i) => (
          <span
            key={i}
            style={{
              left: `calc(50% + ${p.x.toFixed(2)}cqi)`,
              top: `calc(50% + ${p.y.toFixed(2)}cqi)`,
              fontSize: `${p.size.toFixed(2)}cqi`,
            }}
          >
            <Emoji name={p.name} urls={urls} />
          </span>
        ))}
      </div>
    </div>
  );
}

function Confetti() {
  const colors = ["var(--yellow)", "var(--cyan)", "var(--snow)", "var(--orange)", "var(--green)", "var(--blue)"];
  return (
    <div className="burst" aria-hidden="true">
      {Array.from({ length: 46 }, (_, i) => {
        const a = (i / 46) * Math.PI * 2 + (i % 3) * 0.2;
        const d = 28 + ((i * 29) % 40);
        return (
          <i
            key={i}
            style={
              {
                "--x": `${(Math.cos(a) * d).toFixed(1)}cqi`,
                "--y": `${(Math.sin(a) * d - 10).toFixed(1)}cqi`,
                "--r": `${(i * 47) % 360}deg`,
                background: colors[i % colors.length],
                animationDelay: `${(i % 5) * 30}ms`,
                borderRadius: i % 3 === 0 ? "50%" : "2px",
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

export function buildSlides(
  s: Stats,
  urls: Record<string, string>,
  summary: ReactNode,
  ranks: Ranks = {},
  nearby: Row[] = [],
): Slide[] {
  const slides: Slide[] = [];
  const add = (id: string, bg: string, fg: string, label: string, body: ReactNode, field?: string) =>
    slides.push({ id, bg, fg, label, body, field });
  const first = s.user.name.split(" ")[0];

  add(
    "intro",
    "var(--red)",
    "var(--snow)",
    `Hi ${first}`,
    <>
      {s.user.avatar && <img className="avatar" src={s.user.avatar} alt="" />}
      <Big text={String(s.year)} />
      <p className="lede">
        {s.year} was a wild year on the Slack {first}! Let's take a look at what you got up to on Slack...
      </p>
      <p className="note">
        <a className="star" href="https://sumner.etcetc.to/goodlight" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {SONG.title} by {SONG.artist}
        </a>
      </p>
    </>,
  );

  const m = s.more;
  const yoy =
    m.lastYear && m.lastYear >= 20
      ? s.total >= m.lastYear
        ? `That's ${pct(s.total / m.lastYear - 1)} more than ${s.year - 1}.`
        : `That's ${pct(1 - s.total / m.lastYear)} fewer than ${s.year - 1}.`
      : null;
  const since =
    m.memberSince && Number(m.memberSince.slice(0, 4)) < s.year
      ? `Posting since ${date(m.memberSince, true)}, what a veteran!`
      : null;

  add(
    "total",
    "var(--yellow)",
    "var(--ink)",
    "Messages sent",
    <>
      <Drift lines={s.snippets} urls={urls} />
      <p className="lede">This year you sent</p>
      <Big text={num(s.total)} />
      <p className="lede">
        messages. That works out to about {num(Math.max(1, s.perDay))} a day
        {s.activeDays > 1 && s.complete ? `, across ${num(s.activeDays)} different days` : ""}.
      </p>
      {(yoy || since) && (
        <p className="note">
          {yoy}
          {yoy && since ? " " : ""}
          {since}
        </p>
      )}
    </>,
  );

  const board = ranks.messages;
  if (board && board.of > 1) {
    const others = (["streak", "upvotes"] as const).flatMap((m) =>
      ranks[m] && ranks[m].of > 1 ? [[m, ranks[m]] as const] : [],
    );
    add(
      "rank",
      "var(--orange)",
      "var(--ink)",
      "Leaderboard",
      <>
        <p className="lede">Out of {num(board.of)} people who have opened their wrapped so far, you&apos;re</p>
        <Big text={`#${num(board.rank)}`} max={0.42} />
        <p className="lede">
          for messages sent
          {board.rank <= Math.max(1, Math.ceil(board.of / 10)) ? ", which puts you in the top 10%" : ""}.
        </p>
        {nearby.length > 1 && (
          <ol className="ranked board" aria-label="Where you sit on the leaderboard">
            {nearby.map((r) => (
              <li key={`${r.rank}-${r.name}`} className={r.you ? "you" : undefined}>
                <span className="n">#{num(r.rank)}</span>
                {r.avatar ? <img className="pfp" src={r.avatar} alt="" loading="lazy" /> : <span className="pfp" />}
                <span className="who">{r.you ? "You" : r.name}</span>
                <span className="n">{num(r.score)}</span>
              </li>
            ))}
          </ol>
        )}
        {others.length > 0 && (
          <ol className="ranked" aria-label="Other rankings">
            {others.map(([m, r]) => (
              <li key={m}>
                <span>{RANK_LABEL[m]}</span>
                <span className="n">#{num(r.rank)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="note">The board grows as more people open theirs, so check back.</p>
      </>,
    );
  }

  const busiest = s.months[s.busiestMonth];
  add(
    "months",
    "var(--cyan)",
    "var(--ink)",
    "Busiest month",
    <>
      <Big text={MONTHS[s.busiestMonth]} face="head" max={0.4} />
      <p className="lede">was your most talkative month, with {num(busiest)} messages. What a chatterbox!</p>
      <Bars values={s.months} labels={MONTHS.map((m) => m[0])} peak={s.busiestMonth} />
      {s.busiestDay && (
        <p className="note">
          Your biggest single day was {date(s.busiestDay.date)}, with {num(s.busiestDay.count)} messages.
        </p>
      )}
    </>,
  );

  if (s.topChannels.length) {
    const [top, ...rest] = s.topChannels;
    const home = s.channelInfo?.[top.name];
    add(
      "channels",
      "var(--green)",
      "var(--ink)",
      "Top channel",
      <>
        <Drift lines={s.channelSnippets} urls={urls} rows={4} />
        <p className="lede">You lived in</p>
        <Big text={`#${top.name}`} max={0.34} />
        <p className="lede">
          with {s.topChannelsExact ? "" : "about "}
          {num(top.count)} of your messages being there alone!
        </p>
        {home && (
          <p className="note">
            {home.yours
              ? `You started it in ${yearOf(home.created)}, and ${num(home.members)} people have joined since.`
              : `It has ${num(home.members)} members and has been around since ${yearOf(home.created)}.`}
          </p>
        )}
        {rest.length > 0 && (
          <ol className="ranked" aria-label="Other top channels">
            {rest.map((c) => (
              <li key={c.name}>
                <span>
                  #{c.name}
                  {s.channelInfo?.[c.name]?.yours && <small className="yours">you started it</small>}
                </span>
                <span className="n">{num(c.count)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="note">
          You posted in {(s.postedExact ?? s.complete) ? "" : "at least "}
          {num(s.channelCount)} conversations in total.
        </p>
      </>,
    );
  }

  if (m.memberOf && m.memberOf.length > 1) {
    const posted = m.memberOf.length - (m.lurking ?? 0);
    add(
      "joined",
      "var(--blue)",
      "var(--snow)",
      "Channels you're in",
      <>
        <p className="lede">You&apos;re a member of</p>
        <Big text={num(m.memberOf.length)} max={0.3} />
        <p className="lede">
          public channels. You posted in {(s.postedExact ?? s.complete) ? "" : "at least "}
          {num(posted)} of them this year and quietly read the other {num(m.lurking ?? 0)}.
        </p>
        <ul className="chips" aria-label="Channels you're in" tabIndex={0} onPointerDown={(e) => e.stopPropagation()}>
          {m.memberOf.map((c) => (
            <li key={c.name} data-posted={c.posted}>
              #{c.name}
            </li>
          ))}
        </ul>
      </>,
    );
  }

  const sky = skyAt(s.peakHour);
  add(
    "clock",
    sky.bg,
    sky.fg,
    "Peak hour",
    <>
      <Celestial hour={s.peakHour} body={sky.body} />
      <p className="lede">You were most active around</p>
      <Big text={hour(s.peakHour)} max={0.4} />
      <p className="lede">
        {s.nightShare >= 0.1
          ? `${pct(s.nightShare)} of your messages went out between midnight and 5am.`
          : `${WEEKDAYS[s.busiestWeekday]} was your busiest day of the week.`}
      </p>
      <Bars
        values={s.hours}
        labels={[
          "12a",
          "",
          "",
          "",
          "",
          "",
          "6a",
          "",
          "",
          "",
          "",
          "",
          "12p",
          "",
          "",
          "",
          "",
          "",
          "6p",
          "",
          "",
          "",
          "",
          "",
        ]}
        peak={s.peakHour}
      />
    </>,
    sky.field,
  );

  add(
    "threads",
    "var(--orange)",
    "var(--ink)",
    "Threads",
    <>
      <Big text={pct(s.threadShare)} />
      <p className="lede">
        of your messages were replies in a thread.{" "}
        {s.threadShare >= 0.5
          ? "You'd rather keep a conversation going than start a new one."
          : "You like starting conversations in the channel itself!"}
      </p>
      <p className="note">
        {pct(s.kindShare.public)} went to public channels and {pct(s.kindShare.dm + s.kindShare.group)} to DMs.
      </p>
    </>,
  );

  const fav = s.favorite;
  const behind = (s.closeBehind ?? []).filter((x) => x.name);
  if (fav?.name) {
    add(
      "favorite",
      "var(--purple)",
      "var(--snow)",
      "Favorite person",
      <>
        {fav.avatar && <img className="avatar" src={fav.avatar} alt="" />}
        <p className="lede">Your favorite person this year was</p>
        <Big text={fav.name} face="head" max={0.34} />
        <p className="lede">
          You sent them {fav.exact ? "" : "about "}
          {num(fav.count)} DMs. They must be pretty special!
        </p>
        {behind.length > 0 && (
          <>
            <p className="note">Close behind:</p>
            <ol className="ranked people" aria-label="The other people you DM'd most">
              {behind.map((x, i) => (
                <li key={x.id}>
                  <span className="n">#{i + 2}</span>
                  {x.avatar ? <img className="pfp" src={x.avatar} alt="" loading="lazy" /> : <span className="pfp" />}
                  <span className="who">{x.name}</span>
                  <span className="n">
                    {fav.exact ? "" : "~"}
                    {num(x.count)}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </>,
    );
  }

  const emoji = s.topEmoji[0];
  const reaction = s.topReactions[0];
  if (emoji || reaction) {
    const spiral = [...new Set([...s.topEmoji, ...s.topReactions].map((e) => e.name.split("::")[0]))];
    add(
      "emoji",
      "var(--snow)",
      "var(--ink)",
      "Emoji",
      <>
        <Spiral names={spiral} urls={urls} />
        <Emoji name={(emoji ?? reaction).name} urls={urls} big />
        {emoji ? (
          <p className="lede">
            Recognize that? That was your favorite emoji, in {s.complete ? "" : "about "}
            {num(emoji.count)} of your messages.
          </p>
        ) : (
          <p className="lede">That was your favorite reaction.</p>
        )}
        {reaction && (
          <p className="lede">
            You reacted {num(s.reactionsGiven)} times
            {emoji ? (
              <>
                , mostly with a <Emoji name={reaction.name} urls={urls} />
              </>
            ) : (
              ""
            )}
          </p>
        )}
        {s.topEmoji.length > 1 && (
          <p className="note">
            A few honorable mentions:{" "}
            {s.topEmoji.slice(1).map((e) => (
              <Emoji key={e.name} name={e.name} urls={urls} />
            ))}
          </p>
        )}
      </>,
    );
  }

  if (s.topWords.length >= 3) {
    add(
      "words",
      "var(--blue)",
      "var(--snow)",
      "Words",
      <>
        <p className="lede">
          Everyone loves words and you're no exception! You had a few personal favorites this year:
        </p>
        <WordCloud words={s.topWords} />
        <p className="note">
          {num(s.wordsTotal)} words this year, thats roughly {Math.round(s.avgWords)} per message!
        </p>
      </>,
    );
  }

  const sw = s.swears;
  if (sw && (sw.messages > 0 || s.total >= 50)) {
    const about = s.complete ? "" : "about ";
    add(
      "language",
      "var(--red)",
      "var(--snow)",
      "Language",
      sw.messages > 0 ? (
        <>
          <p className="lede">You swore in {about}</p>
          <Big text={num(sw.messages)} />
          <p className="lede">
            messages, which was {pct(sw.share)} of everything you sent
            {sw.top ? (
              <>
                . Your favorite one was <strong>{sw.top}</strong>, and yet you still kiss your mother with that mouth..
              </>
            ) : null}
            .
          </p>
          <p className="note">
            {sw.share >= 0.1
              ? "The mods have noticed."
              : sw.share >= 0.02
                ? "Only when it counted."
                : "Practically a saint."}
          </p>
        </>
      ) : (
        <>
          <Confetti />
          <Big text="0" />
          <p className="lede">swears in {num(s.total)} messages. What a saint!</p>
        </>
      ),
    );
  }

  const { up, down, star } = s.votes;
  const pending = m.votesPending;
  if (pending && pending.up + pending.down > 0) {
    const n = pending.up + pending.down + (pending.star ?? 0);
    add(
      "votes",
      "var(--green)",
      "var(--ink)",
      "Votes",
      <>
        <p className="lede">Still counting votes</p>
        <Big text={num(pending.up)} max={0.4} />
        <p className="lede">
          of your messages got an <Emoji name={urls.upvote ? "upvote" : "+1"} urls={urls} /> this year
          {pending.down ? (
            <>
              {pending.star ? ", " : ", and "}
              {num(pending.down)} got a <Emoji name={urls.downvote ? "downvote" : "-1"} urls={urls} />
            </>
          ) : null}
          {pending.star ? (
            <>
              , and {num(pending.star)} got a <Emoji name="star" urls={urls} />
            </>
          ) : null}
          .
        </p>
        <p className="note">
          Slack only tells us how many votes a message got one message at a time, so finding your most upvoted takes a
          while. Check back in {n < 45 ? "a minute or two" : `about ${num(Math.ceil(n / 45))} minutes`}.
        </p>
      </>,
    );
  } else if (up || down) {
    add(
      "votes",
      "var(--green)",
      "var(--ink)",
      "Votes",
      <>
        <p className="lede">The room had opinions.</p>
        {up && <Vote v={up} name="upvote" urls={urls} verb="Your most upvoted message, posted" />}
        {down && <Vote v={down} name="downvote" urls={urls} verb="Your most downvoted, posted" />}
      </>,
    );
  }

  if (pending && !pending.up && !pending.down && pending.star) {
    add(
      "stars",
      "var(--ink)",
      "var(--yellow)",
      "Stars",
      <>
        <p className="lede">Still counting stars</p>
        <Big text={num(pending.star)} max={0.4} />
        <p className="lede">
          of your messages got a <Emoji name="star" urls={urls} /> this year.
        </p>
        <p className="note">
          Slack only tells us how many stars a message got one message at a time, so finding your most starred takes a
          while. Check back in{" "}
          {pending.star < 45 ? "a minute or two" : `about ${num(Math.ceil(pending.star / 45))} minutes`}.
        </p>
      </>,
    );
  } else if (!pending && star) {
    add(
      "stars",
      "var(--ink)",
      "var(--yellow)",
      "Stars",
      <>
        <p className="lede">Hall of fame material.</p>
        <Vote v={star} name="star" urls={urls} verb="Your most starred message, posted" />
      </>,
    );
  }

  if (s.total > 0) {
    const about = s.complete ? "" : "about ";
    const facts = [
      s.complete && s.activeDays > 1 && { n: num(s.activeDays), label: "days you posted" },
      m.reactedShare !== null &&
        m.reactedShare > 0 && { n: pct(m.reactedShare), label: "of your messages got a reaction" },
      s.facts.questions > 0 && { n: num(s.facts.questions), label: `${about}questions asked` },
      s.facts.links > 0 && { n: num(s.facts.links), label: `${s.facts.linksExact ? "" : about}links shared` },
      m.pinned ? { n: num(m.pinned), label: m.pinned === 1 ? "message pinned" : "messages pinned" } : null,
      s.facts.people > 0 && {
        n: num(s.facts.people),
        label: s.complete ? "people you mentioned" : "people mentioned, at least",
      },
      s.facts.longest > 20 && {
        n: num(s.facts.longest),
        label: `words in your longest message${s.longest?.channel ? `, in #${s.longest.channel}` : ""}`,
      },
    ].filter((x): x is { n: string; label: string } => !!x);
    const streak = s.longestStreak && s.longestStreak > 1 ? s.longestStreak : null;
    add(
      "moments",
      "var(--yellow)",
      "var(--ink)",
      "Moments",
      <>
        {streak && (
          <>
            <Big text={String(streak)} max={0.36} />
            <p className="lede">days in a row was your longest posting streak.</p>
          </>
        )}
        {facts.length > 0 && (
          <dl className="facts">
            {facts.slice(0, streak ? 4 : 6).map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.n}</dd>
              </div>
            ))}
          </dl>
        )}
        {s.firstMessage && (
          <>
            <p className="note">
              Your first message of the year was on {date(s.firstMessage.date)}
              {s.firstMessage.channel ? ` in #${s.firstMessage.channel}` : " in a DM"}
              {s.firstMessage.text ? ":" : "."}
            </p>
            {s.firstMessage.text && <blockquote className="quote quote-short">{s.firstMessage.text}</blockquote>}
          </>
        )}
      </>,
    );
  }

  if (m.hackatime) {
    const langs = m.hackatime.languages;
    const charted = langs.some((l) => l.hours > 0);
    const names = langs.slice(0, 3).map((l) => l.name);
    const topProject = m.hackatime.projects[0];
    add(
      "hackatime",
      "var(--purple)",
      "var(--snow)",
      "Hackatime",
      <>
        <p className="lede">When you weren't Slacking off, you were coding! You logged</p>
        <Big text={num(m.hackatime.hours)} max={charted ? (topProject ? 0.28 : 0.34) : 0.46} />
        <p className="lede">
          hours of code on Hackatime
          {charted || !names.length
            ? "."
            : `, mostly in ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}.`}
        </p>
        {charted && <Langs langs={langs.slice(0, 6)} />}
        {topProject && (
          <p className="lede">
            Spread over {num(m.hackatime.projectCount)} project{m.hackatime.projectCount === 1 ? "" : "s"}, with{" "}
            <b>{topProject.name}</b> taking {num(Math.round(topProject.hours))} h.
          </p>
        )}
        <p className="note">Data from your public Hackatime stats!</p>
      </>,
    );
  }

  add(
    "summary",
    "var(--red)",
    "var(--snow)",
    "Summary",
    <>
      <Ribbons />
      {s.user.avatar && <img className="avatar summary-avatar" src={s.user.avatar} alt="" />}
      {summary}
      <div className="credits">
        <a className="star" href={REPO} target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d={siGithub.path} fill="currentColor" />
          </svg>
          Star on GitHub
        </a>
        <a className="star" href="https://sumner.etcetc.to/goodlight" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {SONG.title} by {SONG.artist}
        </a>
      </div>
    </>,
  );
  return slides;
}

export function SummaryBody({ s, urls, children }: { s: Stats; urls: Record<string, string>; children?: ReactNode }) {
  const emoji = s.topEmoji[0] ?? s.topReactions[0];
  // the summary gets screenshotted and shared, so it never names a private channel
  const top = s.topChannels.find((c) => c.public);
  return (
    <>
      <Fit text={`${s.user.name}'s ${s.year}`} face="head" max={0.16} />
      <dl className="summary">
        <div>
          <dt>Messages</dt>
          <dd>{num(s.total)}</dd>
        </div>
        <div>
          <dt>Top channel</dt>
          <dd>{top ? `#${top.name}` : "DMs"}</dd>
        </div>
        <div>
          <dt>Peak hour</dt>
          <dd>{hour(s.peakHour)}</dd>
        </div>
        <div>
          <dt>Busiest month</dt>
          <dd>{MONTHS[s.busiestMonth]}</dd>
        </div>
        <div>
          <dt>Favorite emoji</dt>
          <dd>{emoji ? <Emoji name={emoji.name} urls={urls} /> : "none"}</dd>
        </div>
      </dl>
      {children}
    </>
  );
}

// how long each slide stays up before moving on; the summary waits for you
const DURATIONS: Record<string, number> = {
  intro: 6000,
  joined: 10000,
  votes: 10000,
  stars: 10000,
  moments: 10000,
  channels: 9000,
  summary: 0,
};

export function Story({
  stats,
  urls,
  summary,
  ranks,
  nearby,
}: {
  stats: Stats;
  urls: Record<string, string>;
  summary: ReactNode;
  ranks?: Ranks;
  nearby?: Row[];
}) {
  const slides = useMemo(() => buildSlides(stats, urls, summary, ranks, nearby), [stats, urls, summary, ranks, nearby]);
  const [i, setI] = useState(0);
  const go = useCallback((d: number) => setI((x) => Math.min(slides.length - 1, Math.max(0, x + d))), [slides.length]);
  const music = useMusic();
  const { kick } = music;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") (kick(), go(1));
      if (e.key === "ArrowLeft") (kick(), go(-1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, kick]);

  // auto-advance: the current progress segment is a css animation, and its end moves the story on
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    // auto-advancing content has to be stoppable, so reduced-motion users start paused
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const slide = slides[i];
  const dur = DURATIONS[slide.id] ?? 7000;
  const running = !paused && !held && !hidden && dur > 0;
  const release = () => setHeld(false);
  return (
    <main className="stage" style={{ "--field": slide.field ?? slide.bg } as CSSProperties}>
      <section
        className="card"
        style={{ "--bg": slide.bg, "--fg": slide.fg } as CSSProperties}
        aria-roledescription="story"
        aria-label={`${slide.label}, ${i + 1} of ${slides.length}`}
        data-slide={slide.id}
        data-playing={running}
        onPointerDown={() => (kick(), setHeld(true))}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        <div className="progress" aria-hidden="true">
          {slides.map((x, j) => (
            <span key={x.id} data-on={j < i || (j === i && dur === 0)}>
              {j === i && dur > 0 && (
                <b
                  key={i}
                  style={{ animationDuration: `${dur}ms`, animationPlayState: running ? "running" : "paused" }}
                  onAnimationEnd={() => go(1)}
                />
              )}
            </span>
          ))}
        </div>
        <button
          type="button"
          className="control play"
          onClick={() => setPaused((p) => !p)}
          onPointerDown={(e) => e.stopPropagation()}
          aria-pressed={!paused}
          aria-label={paused ? "Play the story" : "Pause the story"}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            {paused ? (
              <path d="M7 5l12 7-12 7z" fill="currentColor" />
            ) : (
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
            )}
          </svg>
        </button>
        <SoundToggle playing={music.playing} onToggle={music.toggle} />
        <div className="taps">
          <button type="button" aria-label="Previous" onClick={() => (kick(), go(-1))} disabled={i === 0} />
          <button type="button" aria-label="Next" onClick={() => (kick(), go(1))} disabled={i === slides.length - 1} />
        </div>
        <div key={slide.id} className="slide" aria-live="polite">
          {slide.body}
        </div>
      </section>
    </main>
  );
}

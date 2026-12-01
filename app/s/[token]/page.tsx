import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { Fit } from "@/components/Fit";
import { unicodeEmoji } from "@/lib/emoji";
import { hour, MONTHS, num, pct } from "@/lib/format";
import { readShare } from "@/lib/shared";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = await readShare((await params).token);
  if (!card) return { title: "Slack Wrapped" };
  const title = `${card.name}'s ${card.year} on the Hack Club Slack`;
  const description = `${num(card.total)} messages, mostly in ${card.topChannel ? `#${card.topChannel}` : "DMs"}.`;
  const rank = card.rank && card.rank.of > 1 ? `#${num(card.rank.rank)} of ${num(card.rank.of)}` : null;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "Hack Club Slack Wrapped" },
    twitter: { card: "summary_large_image", title, description },
    // slack shows twitter label/data pairs as short fields under the unfurl
    other: {
      "twitter:label1": "Messages",
      "twitter:data1": num(card.total),
      "twitter:label2": rank ? "Rank" : "Top channel",
      "twitter:data2": rank ?? (card.topChannel ? `#${card.topChannel}` : "DMs"),
    },
  };
}

export default async function SharedPage({ params }: Props) {
  const card = await readShare((await params).token);
  if (!card) notFound();
  const emoji = card.emoji;
  return (
    <main className="shared" style={{ "--field": "var(--yellow)" } as CSSProperties}>
      <article className="shared-card">
        {card.avatar && <img className="avatar" src={card.avatar} alt="" />}
        <h1 className="head shared-title">
          {card.name}&apos;s {card.year} on the Hack Club Slack
        </h1>
        <Fit text={num(card.total)} max={0.4} />
        <p className="lede">
          messages sent
          {card.rank && card.rank.of > 1
            ? `, #${num(card.rank.rank)} of the ${num(card.rank.of)} people who've opened theirs`
            : ""}
        </p>
        <dl className="summary">
          <div>
            <dt>Top channel</dt>
            <dd>{card.topChannel ? `#${card.topChannel}` : "DMs"}</dd>
          </div>
          <div>
            <dt>Peak hour</dt>
            <dd>{hour(card.peakHour)}</dd>
          </div>
          <div>
            <dt>Busiest month</dt>
            <dd>{MONTHS[card.busiestMonth]}</dd>
          </div>
          <div>
            <dt>In threads</dt>
            <dd>{pct(card.threadShare)}</dd>
          </div>
          <div>
            <dt>Emoji</dt>
            <dd>
              {emoji ? (
                emoji.url ? (
                  <img className="emoji-inline" src={emoji.url} alt={`:${emoji.name}:`} />
                ) : (
                  (unicodeEmoji(emoji.name) ?? `:${emoji.name}:`)
                )
              ) : (
                "none"
              )}
            </dd>
          </div>
        </dl>
        <div className="actions">
          <a className="btn" href="/" style={{ background: "var(--ink)", color: "var(--snow)" }}>
            Get your own
          </a>
        </div>
      </article>
    </main>
  );
}

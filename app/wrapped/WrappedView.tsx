"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Story, SummaryBody } from "@/components/Story";
import type { Ranks, Row } from "@/lib/board";
import { localize } from "@/lib/rhythm";
import type { Stats } from "@/lib/stats";
import { SignOut, StartButton } from "./Status";

type Ready = { stats: Stats; urls: Record<string, string>; ranks?: Ranks; nearby?: Row[] };

// the page renders once in the time zone slack has on file, then redoes the clock stats in the browser's
function useLocal(stats: Stats) {
  const [tz, setTz] = useState<string | null>(null);
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return useMemo(() => (tz ? localize(stats, tz) : stats), [stats, tz]);
}

export function WrappedView({ ready }: { ready: Ready }) {
  const stats = useLocal(ready.stats);
  const summary = useMemo(
    () =>
      stats.total === 0 ? null : (
        <SummaryBody s={stats} urls={ready.urls}>
          <ShareButton />
          <div className="actions">
            <StartButton label="Recount" fresh quiet />
            <SignOut />
          </div>
        </SummaryBody>
      ),
    [stats, ready.urls],
  );
  if (!summary) {
    return (
      <main className="status">
        <h1 className="head status-title">Nothing from {stats.year} yet</h1>
        <p className="lede">
          Slack search didn&apos;t find any messages you sent this year. Post something and come back.
        </p>
        <div className="actions">
          <StartButton label="Check again" fresh />
          <SignOut />
        </div>
      </main>
    );
  }
  return <Story stats={stats} urls={ready.urls} ranks={ready.ranks} nearby={ready.nearby} summary={summary} />;
}

function ShareButton() {
  const [link, setLink] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "copied" | "failed">("idle");
  const flash = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function make() {
    setState("busy");
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      if (!res.ok) throw new Error();
      setLink(`${location.origin}/s/${((await res.json()) as { id: string }).id}`);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      clearTimeout(flash.current);
      flash.current = setTimeout(() => setState("idle"), 1400);
    } catch {
      setState("failed");
    }
  }

  const label = link ? link.replace(/^https?:\/\//, "") : "Share your wrapped";
  return (
    <>
      <div className="actions">
        <button
          className="btn share"
          type="button"
          onClick={() => (link ? copy(link) : make())}
          disabled={state === "busy"}
          aria-busy={state === "busy"}
          data-copied={state === "copied"}
          aria-label={state === "busy" ? "Making your link" : link ? `Copy ${label}` : undefined}
        >
          {state === "busy" ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <>
              {label}
              {link && (
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  {state === "copied" ? (
                    <path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : (
                    <path
                      d="M9 9h10v10H9zM5 15V5h10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  )}
                </svg>
              )}
            </>
          )}
        </button>
      </div>
    </>
  );
}

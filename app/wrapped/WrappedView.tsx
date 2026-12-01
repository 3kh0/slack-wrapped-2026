"use client";

import { useMemo, useRef, useState } from "react";
import { Story, SummaryBody } from "@/components/Story";
import type { Ranks } from "@/lib/board";
import type { Stats } from "@/lib/stats";
import { SignOut, StartButton } from "./Status";

type Ready = { stats: Stats; urls: Record<string, string>; ranks?: Ranks };

export function WrappedView({ ready }: { ready: Ready }) {
  const summary = useMemo(
    () =>
      ready.stats.total === 0 ? null : (
        <SummaryBody s={ready.stats} urls={ready.urls}>
          <ShareButton />
          <div className="actions">
            <StartButton label="Recount" fresh quiet />
            <SignOut />
          </div>
        </SummaryBody>
      ),
    [ready],
  );
  if (!summary) {
    return (
      <main className="status">
        <h1 className="head status-title">Nothing from {ready.stats.year} yet</h1>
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
  return <Story stats={ready.stats} urls={ready.urls} ranks={ready.ranks} summary={summary} />;
}

function ShareButton() {
  const [link, setLink] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "copied" | "failed">("idle");
  const flash = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function make() {
    setState("busy");
    try {
      const res = await fetch("/api/share", { method: "POST" });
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

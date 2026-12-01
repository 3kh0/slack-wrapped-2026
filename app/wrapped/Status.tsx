"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { YEAR } from "@/lib/config";

export function SignOut() {
  return (
    <form action="/api/auth/logout" method="post">
      <button className="btn btn-quiet" type="submit">
        Sign out
      </button>
    </form>
  );
}

export function StartButton({
  label,
  fresh = false,
  quiet = false,
}: {
  label: string;
  fresh?: boolean;
  quiet?: boolean;
}) {
  return (
    <form action={`/api/wrapped/start${fresh ? "?fresh=1" : ""}`} method="post">
      <button className={quiet ? "btn btn-quiet" : "btn"} type="submit">
        {label}
      </button>
    </form>
  );
}

function ago(ms: number) {
  const m = Math.round(ms / 60000);
  return m < 1 ? "just now" : m === 1 ? "a minute ago" : `${m} minutes ago`;
}

const HUES = ["red", "orange", "yellow", "green", "cyan", "blue", "purple"];

// twelve month bars bouncing while the real ones get counted
function Counting() {
  return (
    <div className="counting" aria-hidden="true">
      {"JFMAMJJASOND".split("").map((m, i) => (
        <div key={i} style={{ "--hue": `var(--${HUES[i % HUES.length]})`, "--i": i } as CSSProperties}>
          <span />
          <b>{m}</b>
        </div>
      ))}
    </div>
  );
}

export function Processing({ since }: { since: number }) {
  const router = useRouter();
  const [now, setNow] = useState(since);
  useEffect(() => {
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    const poll = setInterval(() => router.refresh(), 20_000);
    return () => (clearInterval(tick), clearInterval(poll));
  }, [router]);

  return (
    <main className="status" aria-busy="true">
      <Counting />
      <h1 className="head status-title">We are making your {YEAR} wrapped!</h1>
      <p className="lede">
        Slack only lets us search so fast, so this can take a while when we have a lot of people signing in at once. You
        can close this tab and we&apos;ll send you a DM on Slack once it&apos;s ready.
      </p>
      <p className="note" role="status">
        Started {ago(now - since)}. This page checks again on its own.
      </p>
      <div className="actions">
        <a className="btn btn-quiet" href="/demo">
          See an example while you wait
        </a>
        <SignOut />
      </div>
    </main>
  );
}

export function Failed({ message }: { message: string }) {
  return (
    <main className="status">
      <h1 className="head status-title">Your wrapped didn&apos;t finish</h1>
      <p className="lede">
        Slack stopped answering partway through, with &ldquo;{message}&rdquo;. Starting again picks up from the
        beginning.
      </p>
      <div className="actions">
        <StartButton label="Try again" />
        <SignOut />
      </div>
    </main>
  );
}

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Fit } from "@/components/Fit";
import { Ribbons } from "@/components/Ribbons";
import { wrappedCount } from "@/lib/board";
import { YEAR } from "@/lib/config";
import { getSession } from "@/lib/session";

// a handful reads worse than saying nothing
const MIN_SHOWN = 50;

async function Joined() {
  const n = await wrappedCount();
  if (n < MIN_SHOWN) return null;
  return <span className="joined">{n.toLocaleString("en-US")} Hack Clubbers already got theirs</span>;
}

const ERRORS: Record<string, string> = {
  denied: "Slack sign-in was cancelled. Try again when you're ready.",
  state: "That sign-in link expired. Start again from this page.",
  oauth:
    "Slack didn't accept the sign-in. Try again, and if it keeps failing, the app may still be waiting for workspace approval.",
  workspace: "That account isn't in the Hack Club Slack. Sign in with your Hack Club workspace account.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSession()) redirect("/wrapped");
  const { error } = await searchParams;
  return (
    <main className="landing">
      <Ribbons />
      <div>
        <a className="flag" href="https://hackclub.com">
          <img src="https://assets.hackclub.com/flag-orpheus-top.svg" alt="Hack Club" width={112} />
        </a>
        <div aria-hidden="true">
          <Fit text={String(YEAR)} max={0.75} maxVh={0.225} roll={false} />
        </div>
      </div>
      <div className="landing-body">
        <h1>The Hack Club Slack Wrapped is here</h1>
        {error && ERRORS[error] && (
          <p className="error" role="alert">
            {ERRORS[error]}
          </p>
        )}
        <div className="actions">
          <span className="cta">
            <a className="btn" href="/api/auth/slack">
              Get my {YEAR} wrapped
            </a>
            <Suspense>
              <Joined />
            </Suspense>
          </span>
          <a className="btn btn-quiet" href="/demo">
            See an example
          </a>
        </div>
      </div>
      <p className="landing-foot">
        By signing in, you give this site permission to search your messages which includes your private messages and
        channels. We only keep the summary of your activity, and a few dozen of your public messages to show back to
        you. We delete the rest as soon as the counting is done. This service is operated by a member of Hack Club HQ
        and is open source on <a href="https://github.com/3kh0/slack-wrapped-2026">GitHub</a>, your data is only used to
        generate your wrapped.
      </p>
    </main>
  );
}

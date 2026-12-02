import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { nearby, ranksFor } from "@/lib/board";
import { jobState, startJob } from "@/lib/jobs";
import { getSession } from "@/lib/session";
import { Failed, Processing } from "./Status";
import { WrappedView } from "./WrappedView";

export const dynamic = "force-dynamic";

export default async function WrappedPage() {
  const s = await getSession();
  if (!s) redirect("/");
  let job = await jobState(s.userId);
  if (job.state === "idle") {
    const h = await headers();
    await startJob(s, `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`);
    job = { state: "running", since: Date.now() };
  }
  if (job.state === "ready") {
    const [ranks, near] = await Promise.all([ranksFor(s.userId, job.result.stats), nearby(s.userId, job.result.stats)]);
    return <WrappedView ready={{ ...job.result, ranks, nearby: near }} />;
  }
  if (job.state === "failed") return <Failed message={job.message} />;
  return <Processing since={job.since} />;
}

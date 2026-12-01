import { NextResponse, type NextRequest } from "next/server";
import { jobState, startJob } from "@/lib/jobs";
import { getSession } from "@/lib/session";

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.redirect(new URL("/", req.nextUrl.origin), 303);
  const job = await jobState(s.userId);
  if (job.state !== "running") await startJob(s, req.nextUrl.origin, { fresh: req.nextUrl.searchParams.has("fresh") });
  return NextResponse.redirect(new URL("/wrapped", req.nextUrl.origin), 303);
}

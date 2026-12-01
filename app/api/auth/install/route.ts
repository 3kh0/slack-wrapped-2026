import type { NextRequest } from "next/server";
import { slackApps } from "@/lib/config";
import { authorize } from "@/lib/oauth";

// for an org admin: installs the app with its bot so it can DM people, then signs them in as usual
export function GET(req: NextRequest) {
  const asked = Number(req.nextUrl.searchParams.get("app") ?? 0);
  return authorize(req, asked in slackApps() ? asked : 0, { scope: "chat:write" });
}

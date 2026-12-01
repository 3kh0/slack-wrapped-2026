import { NextResponse, type NextRequest } from "next/server";
import { serverConfig, slackApps } from "@/lib/config";
import { setSession } from "@/lib/session";
import { slack, SlackError } from "@/lib/slack";
import { saveBotToken } from "@/workflows/steps";

type Access = {
  access_token?: string;
  token_type?: string;
  authed_user?: { id: string; access_token?: string };
  team?: { id: string } | null;
  enterprise?: { id: string } | null;
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/?error=${reason}`, req.nextUrl.origin));
    res.cookies.delete("sw_state");
    return res;
  };
  if (q.get("error")) return fail("denied");
  const state = req.cookies.get("sw_state")?.value;
  if (!state || state !== q.get("state") || !q.get("code")) return fail("state");

  const c = serverConfig();
  const app = Number(state.split(".")[0]);
  const creds = slackApps()[app];
  if (!creds) return fail("state");
  let r: Access;
  try {
    r = await slack<Access>("oauth.v2.access", {
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code: q.get("code")!,
      redirect_uri: `${req.nextUrl.origin}/api/auth/callback`,
    });
  } catch (e) {
    if (e instanceof SlackError) return fail("oauth");
    throw e;
  }
  // an org-wide install reports the enterprise and no team
  if (r.team?.id !== c.teamId && r.enterprise?.id !== c.enterpriseId) return fail("workspace");
  if (!r.authed_user?.access_token) return fail("oauth");

  if (r.access_token && r.token_type === "bot") await saveBotToken(r.access_token);
  await setSession({ userId: r.authed_user.id, teamId: c.teamId, token: r.authed_user.access_token, app });
  const res = NextResponse.redirect(new URL("/wrapped", req.nextUrl.origin));
  res.cookies.delete("sw_state");
  return res;
}

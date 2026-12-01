import { NextResponse, type NextRequest } from "next/server";
import { serverConfig, slackApps, USER_SCOPES } from "./config";
import { b64url } from "./crypto";

// sends the browser to slack with the app index baked into state, which the callback reads back to pick the matching secret
export function authorize(req: NextRequest, app: number, extra: Record<string, string>) {
  const c = serverConfig();
  const state = `${app}.${b64url(crypto.getRandomValues(new Uint8Array(24)))}`;
  const url = new URL(c.authorizeUrl);
  const params = {
    client_id: slackApps()[app].clientId,
    user_scope: USER_SCOPES.join(","),
    redirect_uri: `${req.nextUrl.origin}/api/auth/callback`,
    state,
    ...extra,
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.set("sw_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}

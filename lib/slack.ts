import { serverConfig } from "./config";

export class SlackError extends Error {
  constructor(
    public code: string,
    public status = 502,
    public retryAfter?: number,
  ) {
    super(code);
  }
}

export async function slack<T = Record<string, unknown>>(
  method: string,
  params: Record<string, string | number | boolean | undefined>,
  token?: string,
): Promise<T> {
  const body = new URLSearchParams();
  // org-wide user tokens need team_id to know which workspace to search; workspace tokens ignore it
  if (token) body.set("team_id", serverConfig().teamId);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
  const res = await fetch(`${serverConfig().apiBase}/${method}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body,
    cache: "no-store",
  });
  if (res.status === 429) {
    throw new SlackError("ratelimited", 429, Number(res.headers.get("retry-after") ?? 30));
  }
  const json = (await res.json()) as { ok: boolean; error?: string } & T;
  if (!json.ok) {
    const auth = ["invalid_auth", "token_revoked", "account_inactive", "not_authed", "token_expired"];
    throw new SlackError(json.error ?? "unknown_error", auth.includes(json.error ?? "") ? 401 : 502);
  }
  return json;
}

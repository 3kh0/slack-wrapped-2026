export const YEAR = Number(process.env.NEXT_PUBLIC_WRAPPED_YEAR ?? 2026);

export type SlackApp = { clientId: string; clientSecret: string };

// each app has its own rate limits, so users are spread across them: app 0 is the unnumbered pair, then SLACK_CLIENT_ID_1.. with matching _SECRET_n
export function slackApps(): SlackApp[] {
  const apps: SlackApp[] = [
    { clientId: process.env.SLACK_CLIENT_ID ?? "", clientSecret: process.env.SLACK_CLIENT_SECRET ?? "" },
  ];
  for (let n = 1; process.env[`SLACK_CLIENT_ID_${n}`]; n++)
    apps.push({
      clientId: process.env[`SLACK_CLIENT_ID_${n}`]!,
      clientSecret: process.env[`SLACK_CLIENT_SECRET_${n}`] ?? "",
    });
  return apps;
}

export function serverConfig() {
  return {
    sessionSecret: process.env.SESSION_SECRET ?? "",
    teamId: process.env.SLACK_TEAM_ID ?? "T0266FRGM",
    enterpriseId: process.env.SLACK_ENTERPRISE_ID ?? "E09V59WQY1E",
    apiBase: process.env.SLACK_API_BASE ?? "https://slack.com/api",
    authorizeUrl: process.env.SLACK_AUTHORIZE_URL ?? "https://slack.com/oauth/v2/authorize",
  };
}

export const USER_SCOPES = ["search:read", "reactions:read", "users:read", "emoji:read"];

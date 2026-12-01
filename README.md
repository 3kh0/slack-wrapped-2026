# Hack Club Slack Wrapped

The season of wraps is here! Spotify, Youtube, hell even Apple Music have their own year in review, so why not Slack? Hack Club Slack Wrapped is our take for the Slack! It's a fun little project that gives you a recap of your year on the Hack Club Slack

A Spotify Wrapped style recap of your year on the Hack Club Slack. You sign in with Slack and get a story of your year: how much you posted, your busiest month, your favorite channels, the hour you're most active, your top emoji, and your longest streak. You can share a summary card with a link.

## How it works

1. You sign in with Slack. The site gets a token that can only search and read your own stuff.
2. Signing in kicks off a background job (behind the scenes we use [Vercel Workflows](https://workflow-sdk.dev)!) that searches your messages for the year, works out the stats, and saves only the finished summary once done!
3. The job's own log holds your message text, so it is deleted as soon as the run ends.
4. The friendly bot will DM you a link when your wrapped is ready to take a gander at!
5. Profit??

If you have a shit load of messages, the job doesn't fetch all of them for the sake of not taking forever. It takes the first page of every month plus a few random pages, and uses Slack's exact monthly totals to weight the sample to make a best possible guess... its not perfect but it works well enough for a fun summary!

## Setup

1. Get swagged up
2. Create a Slack app from the awesome `slack-manifest.yml`
3. cp `.env.example` to `.env` and fill in the client ID, client secret and a `SESSION_SECRET` (hit a `openssl rand -base64 32`)
4. Run `bun i` and `bun dev`. Results are saved to `.data/` if you run it locally

## Credits

The soundtrack is [Good Light by Sumner](https://sumner.etcetc.to/goodlight). Colors and fonts come from the [Hack Club theme](https://design.hackclub.com)

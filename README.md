# Hack Club Slack Wrapped

[![wraps made](https://img.shields.io/endpoint?url=https%3A%2F%2Fsummary.hackclub.com%2Fapi%2Fbadge)](https://summary.hackclub.com)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/ribbons-dark.png">
  <img src="assets/ribbons-light.png" alt="Orange, yellow and blue ribbons with confetti" width="100%">
</picture>

Tis the season of wraps! Spotify, Youtube, hell even Apple Music have their own year in review, so why not Slack? Hack Club Slack Wrapped is our take for the Slack! It includes a handy sharing feature so you can show off your stats to your friends, and a few fun little easter eggs for those with _exceptional_ stats. The site is open source, so you can even run your own if you want to see your own stats without sending them to us!

## How it works

1. You sign in with Slack. The site gets a token that can only search and read your own stuff.
2. Signing in kicks off a background job (behind the scenes we use [Vercel Workflows](https://workflow-sdk.dev)!) that searches your messages for the year, works out the stats, and saves only the finished summary once done!
3. The job's own log holds your message text, so it is deleted as soon as the run ends.
4. The friendly bot will DM you a link when your wrapped is ready to take a gander at!
5. Profit??

If you have a shit load of messages, the job doesn't fetch all of them for the sake of not taking forever. It takes the first page of every month plus a few random pages, and uses Slack's exact monthly totals to weight the sample to make a best possible guess... its not perfect but it works well enough for a fun summary! Your top channels and the people you DM most are the exception: a sample can't tell apart hundreds of similar conversations, so those get counted exactly by paging through every message (one search per 100 messages, which is why big accounts take a while).

## Setup

1. Get swagged up
2. Create a Slack app from the awesome `slack-manifest.yml`
3. cp `.env.example` to `.env` and fill in the client ID, client secret and a `SESSION_SECRET` (hit a `openssl rand -base64 32`)
4. Run `bun i` and `bun dev`. Results are saved to `.data/` if you run it locally

## Credits

The soundtrack is [Good Light by Sumner](https://sumner.etcetc.to/goodlight). Colors and fonts come from the [Hack Club theme](https://design.hackclub.com)

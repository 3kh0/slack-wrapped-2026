import { serverConfig } from "./config";
import { shortId, verify } from "./crypto";
import { readStoredResult } from "./jobs";
import type { ShareCard } from "./share";
import { keys, readJson } from "./store";

export const SHARE_ID = /^[\w-]{8}$/;

export const shareId = (uid: string, year: number) => shortId(`share:${year}:${uid}`, serverConfig().sessionSecret);

export async function readShare(token: string): Promise<ShareCard | null> {
  // links made before short ids carried the whole signed card
  const card = SHARE_ID.test(token)
    ? await readJson<ShareCard>(keys.share(token))
    : await verify<ShareCard>(token, serverConfig().sessionSecret);
  if (card?.v === 2) return card;
  if (card?.v !== 1) return null;
  if (!card.topChannel) return card;
  const r = await readStoredResult(card.uid).catch(() => null);
  const known = r?.stats.topChannels.find((c) => c.name === card.topChannel);
  return known?.public ? card : { ...card, topChannel: null };
}

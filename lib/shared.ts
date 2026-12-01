import { serverConfig } from "./config";
import { shortId, verify } from "./crypto";
import type { ShareCard } from "./share";
import { keys, readJson } from "./store";

export const SHARE_ID = /^[\w-]{8}$/;

export const shareId = (uid: string, year: number) => shortId(`share:${year}:${uid}`, serverConfig().sessionSecret);

export async function readShare(token: string): Promise<ShareCard | null> {
  // links made before short ids carried the whole signed card
  const card = SHARE_ID.test(token)
    ? await readJson<ShareCard>(keys.share(token))
    : await verify<ShareCard>(token, serverConfig().sessionSecret);
  return card?.v === 1 ? card : null;
}

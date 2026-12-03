import { del, get, list, put } from "@vercel/blob";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { YEAR } from "./config";

// vercel blob in production; a local folder for dev
const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const local = (key: string) => join(/*turbopackIgnore: true*/ process.env.STORE_DIR ?? ".data", key);

export const keys = {
  result: (uid: string) => `results/${YEAR}/${uid}.json`,
  failure: (uid: string) => `failures/${YEAR}/${uid}.json`,
  debug: (uid: string) => `debug/${YEAR}/${uid}.json`,
  bot: "bot-token.json",
  share: (id: string) => `shares/${id}.json`,
  board: `board/${YEAR}/`,
};

export async function readJson<T>(key: string): Promise<T | null> {
  if (!useBlob()) {
    try {
      return JSON.parse(await readFile(local(key), "utf8")) as T;
    } catch {
      return null;
    }
  }
  const r = await get(key, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text()) as T;
}

export async function writeJson(key: string, value: unknown) {
  const body = JSON.stringify(value);
  if (!useBlob()) {
    await mkdir(dirname(local(key)), { recursive: true });
    await writeFile(local(key), body);
    return;
  }
  await put(key, body, {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
  });
}

export async function remove(key: string) {
  if (!useBlob()) return rm(local(key), { force: true });
  await del(key).catch(() => {});
}

export async function listKeys(prefix: string): Promise<string[]> {
  if (!useBlob()) {
    const files = await readdir(local(prefix), { recursive: true }).catch(() => [] as string[]);
    return files.map((f) => prefix + f.split("\\").join("/"));
  }
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs.map((b) => b.pathname));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

export async function removeMany(paths: string[]) {
  if (!paths.length) return;
  if (!useBlob()) return void (await Promise.all(paths.map((k) => rm(local(k), { force: true }))));
  await del(paths).catch(() => {});
}

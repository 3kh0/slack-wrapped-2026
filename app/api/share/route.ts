import { NextResponse } from "next/server";
import { ranksFor } from "@/lib/board";
import { getSession } from "@/lib/session";
import { localize } from "@/lib/rhythm";
import { toShareCard } from "@/lib/share";
import { shareId } from "@/lib/shared";
import { readStoredResult } from "@/lib/jobs";
import { keys, writeJson } from "@/lib/store";

// the card is built from the stored result, so what's shared is what slack said
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const r = await readStoredResult(s.userId);
  if (!r || r.stats.total === 0) return NextResponse.json({ error: "not_ready" }, { status: 404 });
  const { tz } = (await req.json().catch(() => ({}))) as { tz?: unknown };
  const stats = typeof tz === "string" ? localize(r.stats, tz) : r.stats;
  const card = { ...toShareCard(stats, r.urls), rank: (await ranksFor(s.userId, r.stats)).messages ?? null };
  const id = await shareId(s.userId, r.stats.year);
  await writeJson(keys.share(id), card);
  return NextResponse.json({ id });
}

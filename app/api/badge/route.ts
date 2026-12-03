import { NextResponse } from "next/server";
import { wrappedCount } from "@/lib/board";

// https://shields.io/badges/endpoint-badge
export async function GET() {
  const n = await wrappedCount();
  return NextResponse.json(
    {
      schemaVersion: 1,
      label: "wraps made",
      message: n.toLocaleString("en-US"),
      color: "ec3750",
      cacheSeconds: 300,
    },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { num } from "@/lib/format";
import { RIBBONS } from "@/lib/ribbons";
import { readShare } from "@/lib/shared";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A Slack Wrapped summary card";

const C = { red: "#ec3750", orange: "#ff8c37", yellow: "#f1c40f", cyan: "#5bc0de", snow: "#fff6eb" };

// satori reads ttf but not the woff2 the site serves
const font = (f: string) => readFile(join(process.cwd(), "assets", f));
const fonts = Promise.all([font("phantom-sans-400.ttf"), font("phantom-sans-700.ttf"), font("zarathustra-400.ttf")]);

// fetched up front so a slow or missing avatar falls back instead of failing the whole image
async function avatarData(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !type.startsWith("image/")) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const card = await readShare((await params).token);
  const [regular, bold, display] = await fonts;
  const options = {
    ...size,
    fonts: [
      { name: "Phantom Sans", data: regular, weight: 400 as const },
      { name: "Phantom Sans", data: bold, weight: 700 as const },
      { name: "Zarathustra", data: display, weight: 400 as const },
    ],
  };
  if (!card)
    return new ImageResponse(
      <div style={{ display: "flex", width: "100%", height: "100%", background: C.red }} />,
      options,
    );

  const avatar = await avatarData(card.avatar);
  const title = `${card.name}’s ${card.year}`;
  const stat = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={{ fontSize: 24, opacity: 0.8 }}>{label}</div>
      <div style={{ fontSize: 38, fontWeight: 700 }}>{value}</div>
    </div>
  );

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: C.red,
        color: C.snow,
        fontFamily: "Phantom Sans",
      }}
    >
      <svg
        width="500"
        height="630"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        style={{ position: "absolute", left: 0, top: 0 }}
      >
        <defs>
          {RIBBONS.map((r) => (
            <linearGradient key={r.color} id={r.color} x1="0" y1="0" x2="1000" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0.5" stopColor={C[r.color]} />
              <stop offset="0.92" stopColor={C[r.color]} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {RIBBONS.map((r) => (
          <path
            key={r.color}
            d={r.from}
            fill="none"
            stroke={`url(#${r.color})`}
            strokeWidth={r.width * 1.6}
            strokeLinecap="round"
            transform="translate(0 150)"
          />
        ))}
      </svg>
      <div style={{ display: "flex", width: 470, alignItems: "center", justifyContent: "center" }}>
        {avatar ? (
          <img
            src={avatar}
            width={290}
            height={290}
            style={{ borderRadius: 80, border: `10px solid ${C.snow}`, objectFit: "cover" }}
          />
        ) : (
          <div
            style={{
              display: "flex",
              width: 290,
              height: 290,
              borderRadius: 80,
              background: C.snow,
              color: C.red,
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Zarathustra",
              fontSize: 170,
            }}
          >
            {card.name.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          flex: 1,
          paddingRight: 64,
          gap: 26,
        }}
      >
        <div
          style={{
            fontFamily: "Zarathustra",
            fontSize: Math.max(40, Math.min(72, 1180 / title.length)),
            lineHeight: 1.05,
          }}
        >
          {title}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 150, fontWeight: 700, lineHeight: 0.9, letterSpacing: -4 }}>{num(card.total)}</div>
          <div style={{ fontSize: 32, marginTop: 10 }}>messages on the Hack Club Slack</div>
        </div>
        <div style={{ display: "flex", gap: 56 }}>
          {stat("Top channel", card.topChannel ? `#${card.topChannel}` : "DMs")}
        </div>
      </div>
    </div>,
    options,
  );
}

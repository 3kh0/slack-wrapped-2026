"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Ranked } from "@/lib/stats";

type Box = { x: number; y: number; w: number; h: number };
type Placed = { name: string; x: number; y: number; size: number };

export function WordCloud({ words }: { words: Ranked[] }) {
  const probe = useRef<HTMLDivElement>(null);
  const [cloud, setCloud] = useState<{ placed: Placed[]; ratio: number } | null>(null);

  useLayoutEffect(() => {
    const run = () => {
      const spans = [...(probe.current?.children ?? [])] as HTMLElement[];
      if (spans.length !== words.length) return;
      const max = words[0]?.count || 1;
      setCloud(
        layout(
          words.map((w, i) => {
            const size = 3 + 13 * Math.sqrt(w.count / max);
            return { name: w.name, size, width: (spans[i].offsetWidth / 100) * size };
          }),
        ),
      );
    };
    run();
    document.fonts?.ready.then(run);
  }, [words]);

  return (
    <div className="cloud" style={{ aspectRatio: cloud?.ratio ?? 1.2 }}>
      {cloud?.placed.map((p, i) => (
        <span
          key={p.name}
          className="head rise"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            fontSize: `${p.size}cqi`,
            color: `color-mix(in srgb, var(--snow) ${Math.round(100 - (i / cloud.placed.length) * 35)}%, transparent)`,
            animationDelay: `${i * 35}ms`,
          }}
        >
          {p.name}
        </span>
      ))}
      <div ref={probe} className="cloud-probe" aria-hidden="true">
        {words.map((w) => (
          <span key={w.name} className="head">
            {w.name}
          </span>
        ))}
      </div>
    </div>
  );
}

// biggest words first, each walking out along a spiral until it fits without touching the others
function layout(items: { name: string; size: number; width: number }[]) {
  const boxes: Box[] = [];
  const placed: (Box & { name: string; size: number })[] = [];
  for (const it of items) {
    const w = it.width + it.size * 0.35;
    const h = it.size * 1.05;
    for (let t = 0; t < 600; t += 0.08) {
      const b = { x: Math.cos(t) * t * 1.15 - w / 2, y: Math.sin(t) * t - h / 2, w, h };
      if (boxes.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h)) continue;
      boxes.push(b);
      placed.push({ ...b, name: it.name, size: it.size });
      break;
    }
  }
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const bw = Math.max(...boxes.map((b) => b.x + b.w)) - minX;
  const bh = Math.max(...boxes.map((b) => b.y + b.h)) - minY;
  return {
    ratio: bw / bh,
    placed: placed.map((p) => ({
      name: p.name,
      x: ((p.x + p.size * 0.175 - minX) / bw) * 100,
      y: ((p.y + p.size * 0.025 - minY) / bh) * 100,
      size: (p.size / bw) * 100,
    })),
  };
}

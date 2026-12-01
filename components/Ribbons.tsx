"use client";

import { useEffect, useRef } from "react";
import { RIBBONS } from "@/lib/ribbons";

const CONFETTI = [
  { x: "12%", y: "28%", c: "var(--yellow)", s: "dot", d: 0 },
  { x: "78%", y: "22%", c: "var(--cyan)", s: "star", d: 1.2 },
  { x: "88%", y: "52%", c: "var(--snow)", s: "dot", d: 2.4 },
  { x: "40%", y: "18%", c: "var(--orange)", s: "squiggle", d: 0.6 },
  { x: "62%", y: "60%", c: "var(--yellow)", s: "star", d: 1.8 },
  { x: "24%", y: "58%", c: "var(--snow)", s: "squiggle", d: 3 },
];

function Piece({ s, c }: { s: string; c: string }) {
  if (s === "star") return <path d="M12 0 L15 9 L24 12 L15 15 L12 24 L9 15 L0 12 L9 9 Z" fill={c} />;
  if (s === "squiggle")
    return <path d="M2 14 Q8 2 14 14 T26 14" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" />;
  return <circle cx="12" cy="12" r="7" fill={c} />;
}

// streamers across the empty middle of the landing page
export function Ribbons() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) svg.current?.pauseAnimations();
  }, []);
  return (
    <div className="ribbons" aria-hidden="true">
      <svg ref={svg} viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {RIBBONS.map((r, i) => (
          <path
            key={i}
            d={r.from}
            fill="none"
            stroke={`var(--${r.color})`}
            strokeWidth={r.width}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          >
            <animate
              attributeName="d"
              values={`${r.from};${r.to};${r.from}`}
              dur={`${r.dur}s`}
              repeatCount="indefinite"
              calcMode="spline"
              keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
            />
          </path>
        ))}
      </svg>
      {CONFETTI.map((p, i) => (
        <svg
          key={i}
          className="confetti"
          viewBox="0 0 28 28"
          width="28"
          height="28"
          style={{ left: p.x, top: p.y, animationDelay: `-${p.d}s` }}
        >
          <Piece s={p.s} c={p.c} />
        </svg>
      ))}
    </div>
  );
}

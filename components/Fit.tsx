"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";

export type Face = "num" | "head";

// sizes one line of display type to fill its container
export function Fit({
  text,
  face = "num",
  max = 0.5,
  maxVh = Infinity,
  className = "",
  roll = true,
}: {
  text: string;
  face?: Face;
  max?: number;
  maxVh?: number;
  className?: string;
  roll?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = line.current;
    const parent = box.current;
    if (!el || !parent) return;
    const fit = () => {
      el.style.fontSize = "100px";
      const ratio = parent.clientWidth / Math.max(1, el.offsetWidth);
      // glyphs overshoot their advance width a little, so leave a few percent spare
      el.style.fontSize = `${Math.min(ratio * 96, parent.clientWidth * max, window.innerHeight * maxVh)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(parent);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [text, face, max, maxVh]);

  return (
    <div
      ref={box}
      className={`fit ${className}`}
      style={{ "--fit-guess": guess(text, face, max, maxVh) } as CSSProperties}
    >
      {roll && face === "num" && /\d/.test(text) ? (
        <span ref={line} className="num odo" aria-label={text} role="img">
          <Odometer text={text} />
        </span>
      ) : (
        <span ref={line} className={`${face} rise`}>
          {text}
        </span>
      )}
    </div>
  );
}

// rough advance widths in em, so the server renders close to the measured size and nothing jumps on load
function guess(text: string, face: Face, max: number, maxVh: number): string {
  let em = 0;
  for (const ch of text)
    em += /\d/.test(ch)
      ? 0.62
      : /[,.:]/.test(ch)
        ? 0.28
        : ch === "#"
          ? 0.72
          : ch === " "
            ? 0.25
            : face === "head"
              ? 0.52
              : 0.6;
  const parts = [`${(96 / Math.max(em, 0.5)).toFixed(2)}cqi`, `${max * 100}cqi`];
  if (Number.isFinite(maxVh)) parts.push(`${maxVh * 100}vh`);
  return `min(${parts.join(", ")})`;
}

const STRIP = [..."01234567890123456789"];

// each digit rolls up through a full turn before landing, like a car odometer
function Odometer({ text }: { text: string }) {
  let n = 0;
  return [...text].map((ch, i) => {
    if (!/\d/.test(ch))
      return (
        <span key={i} aria-hidden="true">
          {ch}
        </span>
      );
    const style = { "--to": 10 + Number(ch), "--i": n++ } as CSSProperties;
    return (
      <span key={i} className="odo-col" aria-hidden="true">
        <span className="odo-strip" style={style}>
          {STRIP.map((d, j) => (
            <span key={j}>{d}</span>
          ))}
        </span>
      </span>
    );
  });
}

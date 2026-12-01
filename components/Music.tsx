"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const SONG = { src: "/music/good-light.mp3", title: "Good Light", artist: "Sumner" };

const KEY = "sw:muted";
const VOLUME = 0.6;

function readMuted() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean) {
  try {
    localStorage.setItem(KEY, muted ? "1" : "0");
  } catch {}
}

// browsers only allow sound after a gesture, so the first tap or key in the story starts it
export function useMusic() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const fade = useRef<number>(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = new Audio(SONG.src);
    el.loop = true;
    el.preload = "auto";
    el.volume = 0;
    el.addEventListener("play", () => setPlaying(true));
    el.addEventListener("pause", () => setPlaying(false));
    audio.current = el;
    const onHide = () => document.hidden && el.pause();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      cancelAnimationFrame(fade.current);
      el.pause();
      audio.current = null;
    };
  }, []);

  const play = useCallback(() => {
    const el = audio.current;
    if (!el || !el.paused) return;
    el.volume = 0;
    el.play().then(
      () => {
        const start = performance.now();
        const step = (t: number) => {
          el.volume = Math.min(VOLUME, ((t - start) / 1500) * VOLUME);
          if (el.volume < VOLUME) fade.current = requestAnimationFrame(step);
        };
        fade.current = requestAnimationFrame(step);
      },
      () => {},
    );
  }, []);

  const kick = useCallback(() => {
    if (!readMuted()) play();
  }, [play]);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (el && !el.paused) {
      writeMuted(true);
      el.pause();
    } else {
      writeMuted(false);
      play();
    }
  }, [play]);

  return { playing, kick, toggle };
}

export function SoundToggle({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="sound"
      onClick={onToggle}
      onPointerDown={(e) => e.stopPropagation()}
      aria-pressed={playing}
      aria-label={playing ? `Pause ${SONG.title} by ${SONG.artist}` : `Play ${SONG.title} by ${SONG.artist}`}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {playing ? (
          <path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : (
          <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}

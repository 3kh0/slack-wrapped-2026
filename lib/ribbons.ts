export type Ribbon = {
  color: "orange" | "yellow" | "cyan" | "snow";
  width: number;
  dur: number;
  from: string;
  to: string;
};

const wave = (y: number, a: number, phase: number) => {
  const p = (x: number) => (y + a * Math.sin((x / 1000) * Math.PI * 2 + phase)).toFixed(0);
  return `M-100 ${p(-100)} C150 ${p(-300)}, 350 ${p(700)}, 500 ${p(500)} S850 ${p(200)}, 1100 ${p(1100)}`;
};

export const RIBBONS: Ribbon[] = [
  { color: "orange", width: 46, dur: 11, from: wave(330, 90, 0), to: wave(360, 120, 1.6) },
  { color: "yellow", width: 30, dur: 9, from: wave(420, 110, 2.2), to: wave(390, 80, 0.4) },
  { color: "cyan", width: 20, dur: 13, from: wave(500, 70, 4), to: wave(470, 120, 2.8) },
  { color: "snow", width: 8, dur: 8, from: wave(280, 60, 5.2), to: wave(310, 100, 3.6) },
];

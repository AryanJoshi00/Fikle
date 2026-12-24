/**
 * The drawing kit for dish pictures. Everything is seen from above, lit from the top left, in flat colour.
 * Plain numbers in, SVG text out. The same dish always gives the same picture, because chance is seeded by its id.
 */
export interface Pen { r: number; rnd: () => number; id: () => string }
export type Draw = (p: Pen) => string;

const f = (n: number) => String(Math.round(n * 10) / 10);
export function seeded(text: string): () => number {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Point = readonly [number, number];
interface Where { /** Share of the food circle to use. */ spread?: number; /** Moves the group. */ at?: Point; /** Keeps this much of the middle empty. */ hole?: number }
/** Points that keep their distance from each other, so pieces look tossed and not clumped. */
function points(p: Pen, n: number, { spread = 0.88, at = [0, 0], hole = 0 }: Where = {}): Point[] {
  const out: Point[] = [], R = p.r * spread;
  for (let i = 0; i < n; i++) {
    let best: Point = [0, 0], far = -1;
    for (let k = 0; k < 9; k++) {
      const d = R * Math.sqrt(hole * hole + p.rnd() * (1 - hole * hole)), a = p.rnd() * 6.283, c: Point = [d * Math.cos(a), d * Math.sin(a)];
      const near = Math.min(...out.map((o) => Math.hypot(o[0] - c[0], o[1] - c[1])), 999);
      if (near > far) { far = near; best = c; }
    }
    out.push(best);
  }
  return out.map(([x, y]) => [x + at[0], y + at[1]]);
}
/** A closed, slightly uneven outline. */
export function blob(p: Pen, r: number, wobble = 0.05, squash = 1): string {
  const n = 12, pts = Array.from({ length: n }, (_, i): Point => { const a = (i / n) * 6.283, d = r * (1 - wobble + p.rnd() * wobble * 2); return [d * Math.cos(a), d * Math.sin(a) * squash]; });
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = mid(pts[n - 1]!, pts[0]!);
  return `M${f(s[0])} ${f(s[1])}${pts.map((q, i) => { const m = mid(q, pts[(i + 1) % n]!); return `Q${f(q[0])} ${f(q[1])} ${f(m[0])} ${f(m[1])}`; }).join("")}Z`;
}

export const move = (x: number, y: number, d: Draw, turn = 0, size = 1): Draw => (p) => `<g transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${turn})` : ""}${size === 1 ? "" : ` scale(${size})`}">${d(p)}</g>`;
export const group = (...ds: Draw[]): Draw => (p) => ds.map((d) => d(p)).join("");
export const raw = (svg: string): Draw => () => svg;
/** Draws with a different food radius, for a small heap or a side bowl. */
export const within = (r: number, ...ds: Draw[]): Draw => (p) => ds.map((d) => d({ ...p, r })).join("");

/** Round things: peas, chickpeas, seeds, oil. */
export const dots = (n: number, size: number, colour: string, o: Where & { light?: string; shade?: number } = {}): Draw => (p) => {
  const pts = points(p, n, o), path = (dx: number, dy: number) => pts.map(([x, y]) => `M${f(x + dx)} ${f(y + dy)}h0`).join(""), line = (d: string, w: number, c: string, more = "") => `<path d="${d}" stroke="${c}" stroke-width="${f(w)}"${more}/>`;
  return (o.shade === 0 || size < 5 ? "" : line(path(size * 0.12, size * 0.2), size, "#000", ` opacity="${o.shade ?? 0.18}"`)) + line(path(0, 0), size, colour) + (o.light ? line(path(-size * 0.17, -size * 0.18), size * 0.3, o.light) : "");
};
/** Thin things: rice, cumin, shredded cabbage, coconut, ginger. */
export const strands = (n: number, length: number, width: number, colour: string, o: Where & { bend?: number } = {}): Draw => (p) => `<path d="${points(p, n, o).map(([x, y]) => {
  const a = p.rnd() * 6.283, l = length * (0.75 + p.rnd() * 0.5), dx = l * Math.cos(a), dy = l * Math.sin(a), b = (o.bend ?? 0) * (p.rnd() < 0.5 ? -1 : 1);
  return `M${f(x - dx / 2)} ${f(y - dy / 2)}${b ? `q${f(dx / 2 - dy * b)} ${f(dy / 2 + dx * b)} ` : "l"}${f(dx)} ${f(dy)}`;
}).join("")}" stroke="${colour}" stroke-width="${width}"/>`;
/** Copies of one shape, turned at random. */
export const pieces = (n: number, shape: string, o: Where & { turn?: boolean; min?: number; max?: number } = {}): Draw => (p) => {
  const id = p.id(), { turn = true, min = 0.9, max = 1.1 } = o;
  return `<defs><g id="${id}">${shape}</g></defs>${points(p, n, o).map(([x, y]) => `<use href="#${id}" transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${Math.round(p.rnd() * 360)})` : ""} scale(${(min + p.rnd() * (max - min)).toFixed(2)})"/>`).join("")}`;
};
/** Pieces placed by hand: [x, y, turn, size]. */
export const placed = (shape: string, spots: readonly (readonly [number, number, number?, number?])[]): Draw => (p) => { const id = p.id(); return `<defs><g id="${id}">${shape}</g></defs>${spots.map(([x, y, t = 0, s = 1]) => `<use href="#${id}" transform="translate(${x} ${y}) rotate(${t}) scale(${s})"/>`).join("")}`; };

/** Fills the bowl. The curved strokes are where the spoon went. */
export const pool = (colour: string, light: string, dark?: string): Draw => (p) => {
  const swirl = (r: number, from: number, sweep: number) => { const a = from, b = from + sweep; return `M${f(r * Math.cos(a))} ${f(r * Math.sin(a))}A${f(r)} ${f(r)} 0 0 1 ${f(r * Math.cos(b))} ${f(r * Math.sin(b))}`; }, s = p.rnd() * 6;
  return `<circle r="${p.r + 2}" fill="${colour}"/>${dark ? `<path d="${blob(p, p.r * 0.5, 0.16)}" fill="${dark}" opacity=".35" transform="translate(${f(p.r * 0.25)} ${f(p.r * 0.2)})"/>` : ""}<g stroke="${light}" stroke-width="${f(p.r * 0.075)}" opacity=".75"><path d="${swirl(p.r * 0.78, s, 1.5)}${swirl(p.r * 0.56, s + 2.6, 1.3)}${swirl(p.r * 0.34, s + 4.6, 1.6)}${swirl(p.r * 0.8, s + 3.4, 0.7)}"/></g>`;
};
/** A loose heap, a little darker underneath. */
export const heap = (colour: string, dark: string, r = 0.92, wobble = 0.06): Draw => (p) => `<path d="${blob(p, p.r * r, wobble)}" fill="${dark}" transform="translate(4 6)"/><path d="${blob(p, p.r * r, wobble)}" fill="${colour}"/>`;
export const rice = (colour = "#fffdf6", shadow = "#dcd6c8", r = 0.94, n = 250): Draw => group(heap(colour, shadow, r), strands(n, 11, 4.4, shadow, { spread: r * 0.95 }), strands(Math.round(n * 0.9), 11, 3.8, colour, { spread: r * 0.96 }));
export const noodles = (colour: string, dark: string, n = 46): Draw => (p) => {
  const line = () => { const a = p.rnd() * 6.283, d = p.r * (0.15 + p.rnd() * 0.6), c = d * Math.cos(a), e = d * Math.sin(a), r = p.r * (0.2 + p.rnd() * 0.32), s = p.rnd() * 6.283, w = 2 + p.rnd() * 2.2, big = w > Math.PI ? 1 : 0; return `M${f(c + r * Math.cos(s))} ${f(e + r * Math.sin(s))}A${f(r)} ${f(r)} 0 ${big} 1 ${f(c + r * Math.cos(s + w))} ${f(e + r * Math.sin(s + w))}`; };
  return `<circle r="${f(p.r * 0.9)}" fill="${dark}"/>${Array.from({ length: n }, () => { const d = line(); return `<path d="${d}" stroke="${dark}" stroke-width="8"/><path d="${d}" stroke="${colour}" stroke-width="5.4"/>`; }).join("")}`;
};
/** Rotis, dosas and pancakes. */
export const flatbread = (r: number, colour: string, edge: string, spots: string, n = 16, wobble = 0.025): Draw => (p) => {
  const d = blob(p, r, wobble);
  return `<path d="${d}" fill="#000" opacity=".2" transform="translate(5 8)"/><path d="${d}" fill="${edge}"/><path d="${d}" fill="${colour}" transform="scale(.94)"/>${pieces(n, `<path d="${blob(p, 9, 0.25, 0.75)}" fill="${spots}"/>`, { spread: (r / p.r) * 0.82, min: 0.35, max: 1.15 })(p)}`;
};

const DARK = `fill="#000" opacity=".16"`;
const both = (d: string, colour: string, x = 2, y = 4) => `<path d="${d}" ${DARK} transform="translate(${x} ${y})"/><path d="${d}" fill="${colour}"/>`;
const box = (w: number, h: number, r = 4) => `M${-w / 2 + r} ${-h / 2}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-(w - 2 * r)}q${-r} 0 ${-r} ${-r}v${-(h - 2 * r)}q0 ${-r} ${r} ${-r}z`;
/** One piece of each food, about 30 units wide. */
export const FOOD = {
  cube: (colour: string, side: string, w = 30, h = 26) => `${both(box(w, h, 5), side, 3, 5)}<path d="${box(w - 5, h - 6, 4)}" fill="${colour}" transform="translate(-1.5 -2)"/>`,
  coriander: `<path d="M0 0q2 8 1 15" stroke="#2f7a3c" stroke-width="2.4"/><path d="M0 1c-9 3-15-1-14-7 3 0 4-1 5-4 4-1 6 1 9 11zM0 1c9 3 15-1 14-7-3 0-4-1-5-4-4-1-6 1-9 11zM0 1c-6-5-6-13 0-17 6 4 6 12 0 17z" fill="#3f9a4b"/><path d="M0-1v-10M-2-1l-7-4M2-1l7-4" stroke="#8ccf78" stroke-width="1.3"/>`,
  curryLeaf: `${both("M0-19C10-9 9 9 0 19-9 9-10-9 0-19z", "#2c6b3a")}<path d="M0-15v30" stroke="#7fb36a" stroke-width="1.6"/>`,
  basil: `${both("M0-20C16-13 15 8 0 20-15 8-16-13 0-20z", "#3a8b45")}<path d="M0-16v31M0-4l-7-5M0-4l7-5M0 5l-7-5M0 5l7-5" stroke="#8ccf78" stroke-width="1.4"/>`,
  parsley: `<path d="M0 2c-7 4-13 0-11-5 3 0 4-1 4-4 4-1 6 2 7 9zM0 2c7 4 13 0 11-5-3 0-4-1-4-4-4-1-6 2-7 9z" fill="#4a9c43"/>`,
  bayLeaf: `${both("M0-34C13-17 12 16 0 34-12 16-13-17 0-34z", "#7d8a4a")}<path d="M0-29v58M0-12l-6-6M0-12l6-6M0 4l-6-6M0 4l6-6" stroke="#b9c283" stroke-width="1.6"/>`,
  greenChilli: `<path d="M-20 3Q0-9 22 4" stroke="#000" opacity=".16" stroke-width="8" transform="translate(2 4)"/><path d="M-20 3Q0-9 22 4" stroke="#4d9f3c" stroke-width="8"/><path d="M-14-1Q0-7 14-1" stroke="#a5d77f" stroke-width="2"/><path d="M-20 3l-7 3" stroke="#2f6b2c" stroke-width="3.4"/>`,
  chilliRing: `<circle r="5.5" stroke="#4d9f3c" stroke-width="4" fill="#dff0c4"/>`,
  redRing: `<circle r="5" stroke="#d3301f" stroke-width="4" fill="#ffd9b8"/>`,
  redChilli: `<path d="M-23 5Q-2-13 25 6" stroke="#000" opacity=".18" stroke-width="9" transform="translate(2 4)"/><path d="M-23 5Q-2-13 25 6" stroke="#a51e1a" stroke-width="9"/><path d="M-16 0Q-1-9 14-1" stroke="#e5634a" stroke-width="2.4"/><path d="M-23 5l-7 4" stroke="#6b4a22" stroke-width="3"/>`,
  tomato: `${both("M-17-7A18 18 0 0 0 17-7Q0-1-17-7z", "#d93a26")}<path d="M-12-2.5A13 13 0 0 0 12-2.5Q0 1.5-12-2.500z" fill="#f2684a"/><path d="M-6 2h0M0 4h0M6 2h0" stroke="#ffd98a" stroke-width="2.6"/>`,
  tomatoBit: `<path d="${box(13, 11, 4)}" ${DARK} transform="translate(1 3)"/><path d="${box(13, 11, 4)}" fill="#dd3f2a"/><path d="M-3-2h4" stroke="#ff9476" stroke-width="2.4"/>`,
  onion: `<path d="M-14 5A15 15 0 0 1 14 5" stroke="#b05a92" stroke-width="5"/><path d="M-10 6A11 11 0 0 1 10 6" stroke="#f3dbe9" stroke-width="4"/>`,
  onionBit: `<path d="${box(10, 9, 3)}" fill="#f0d3e2" stroke="#c48ab0" stroke-width="1.5"/>`,
  fried: `<path d="M-9 3A10 10 0 0 1 9 3" stroke="#7d3d16" stroke-width="4"/>`,
  lemon: `${both("M-22 0A22 22 0 0 1 22 0Q0 5-22 0z", "#f4c52a", 2, 5)}<path d="M-17.5-1.500A18 18 0 0 1 17.5-1.500Q0 2-17.5-1.500z" fill="#fff0a3"/><path d="M0-1v-15M-2-1l-11-9M2-1l11-9" stroke="#f4c52a" stroke-width="2"/>`,
  lemonSlice: `<circle r="24" ${DARK} cx="2" cy="4"/><circle r="24" fill="#f4c52a"/><circle r="20" fill="#fff0a3"/><path d="M0-18v36M-15.5-9l31 18M-15.5 9l31-18" stroke="#f7d64f" stroke-width="2.6"/>`,
  lime: `${both("M-22 0A22 22 0 0 1 22 0Q0 5-22 0z", "#5aa63a", 2, 5)}<path d="M-17.5-1.500A18 18 0 0 1 17.5-1.500Q0 2-17.5-1.500z" fill="#d8efa0"/><path d="M0-1v-15M-2-1l-11-9M2-1l11-9" stroke="#5aa63a" stroke-width="1.8"/>`,
  halfEgg: `<ellipse rx="24" ry="30" ${DARK} cx="3" cy="6"/><ellipse rx="24" ry="30" fill="#fffaf0"/><circle r="14" cy="3" fill="#f6a81f"/><path d="M-7-1a9 9 0 0 1 7-6" stroke="#ffd877" stroke-width="3"/>`,
  friedEgg: `<path d="M-34-8C-32-30-8-36 8-31 28-34 40-16 34 0 40 20 20 34 2 31-18 38-38 20-34-8z" ${DARK} transform="translate(2 5)"/><path d="M-34-8C-32-30-8-36 8-31 28-34 40-16 34 0 40 20 20 34 2 31-18 38-38 20-34-8z" fill="#fffaf0"/><circle r="15" fill="#f6a81f"/><path d="M-8-4a10 10 0 0 1 8-6" stroke="#ffe08f" stroke-width="3.4"/>`,
  eggBit: `${both("M-14 0C-15-10-4-13 3-10 12-12 16-2 12 5 8 13-3 11-8 10-13 9-14 5-14 0z", "#ffd65c")}<path d="M-7-3q5-5 11-2" stroke="#fff0b5" stroke-width="3"/>`,
  chicken: `${both("M-23 2C-25-14-8-20 6-16 22-15 27 2 18 11 8 21-8 16-14 15-20 14-23 9-23 2z", "#a8551f", 3, 6)}<path d="M-14-3Q-2-13 12-8" stroke="#dc8f4a" stroke-width="5"/>`,
  paleChicken: `${both("M-23 2C-25-14-8-20 6-16 22-15 27 2 18 11 8 21-8 16-14 15-20 14-23 9-23 2z", "#ecd3a7", 3, 6)}<path d="M-14-3Q-2-13 12-8" stroke="#fff3d9" stroke-width="5"/>`,
  prawn: `<path d="M-14 9A17 17 0 1 1 13 11" stroke="#000" opacity=".17" stroke-width="13" transform="translate(2 5)"/><path d="M-14 9A17 17 0 1 1 13 11" stroke="#f0764a" stroke-width="13"/><path d="M-13 4A15 15 0 0 1 10-9" stroke="#ffc3a1" stroke-width="4"/><path d="M-14 9l-9 7M-14 9l-3 11" stroke="#d3532f" stroke-width="5"/>`,
  fish: `${both("M-62 4C-60-24-28-34 14-31 48-29 68-12 62 8 56 26 14 30-20 28-46 27-64 22-62 4z", "#d9b27a", 4, 9)}<path d="M-57 1C-54-22-26-30 14-27 44-25 62-10 57 5 50 20 12 24-20 22-42 21-59 17-57 1z" fill="#fff0d6"/><path d="M-36-20Q-24-2-38 16M-12-24Q2-2-12 20M14-24Q28-2 14 20M37-19Q48-2 38 14" stroke="#e3c08d" stroke-width="4"/>`,
  steak: `${both("M-32 4C-32-22-12-28 0-28 14-28 33-20 32 4 31 20 12 22 0 14-12 22-31 20-32 4z", "#efd2a2", 3, 7)}<path d="M-32 4C-32-22-12-28 0-28 14-28 33-20 32 4" stroke="#7b7f88" stroke-width="5"/><path d="M0-14V8M-16-8Q-10 0-16 10M16-8Q10 0 16 10" stroke="#cf9f63" stroke-width="3"/>`,
  okra: `<circle r="10.5" ${DARK} cx="1.5" cy="3"/><path d="M0-11L9.5-4 7 8H-7L-9.5-4z" fill="#4c8c36" stroke="#4c8c36" stroke-width="5"/><path d="M0-8L7-3 5 6H-5L-7-3z" fill="#cfe59a" stroke="#cfe59a" stroke-width="2"/><path d="M0-4h0M4-1h0M2.5 3.500h0M-2.5 3.500h0M-4-1h0" stroke="#fffbe6" stroke-width="3.2"/>`,
  brinjal: `${both(box(34, 20, 9), "#4d2560", 2, 5)}<path d="${box(28, 10, 5)}" fill="#e9dfb4" transform="translate(0 -2)"/>`,
  brinjalRound: `<circle r="17" ${DARK} cx="2" cy="4"/><circle r="17" fill="#5b2c70"/><circle r="13.5" fill="#efe6c0"/><path d="M-5-4h0M4-6h0M6 3h0M-3 6h0M-8 2h0" stroke="#c9b67c" stroke-width="2.6"/>`,
  zucchini: `<circle r="15" ${DARK} cx="2" cy="4"/><circle r="15" fill="#4f8f3a"/><circle r="12" fill="#e6efb2"/><path d="M-4-3h0M4-4h0M5 3h0M-3 5h0" stroke="#c0cf7a" stroke-width="2.8"/>`,
  cucumber: `<path d="${box(15, 14, 4)}" ${DARK} transform="translate(1 3)"/><path d="${box(15, 14, 4)}" fill="#7dbb58"/><path d="${box(13, 9, 3)}" fill="#e5f3c4" transform="translate(0 1.5)"/>`,
  cucumberSlice: `<circle r="19" ${DARK} cx="2" cy="4"/><circle r="19" fill="#4f9145"/><circle r="16" fill="#dcefb8"/><path d="M0-8h0M7-4h0M7 4h0M0 8h0M-7 4h0M-7-4h0" stroke="#aacb7b" stroke-width="3.6"/>`,
  carrot: `<circle r="13" ${DARK} cx="2" cy="3"/><circle r="13" fill="#ee7d22"/><circle r="6" fill="#ffb05c"/>`,
  capsicum: `<path d="M-14 7Q-12-9 0-8 12-9 14 7" stroke="#000" opacity=".14" stroke-width="7" transform="translate(1 3)"/><path d="M-14 7Q-12-9 0-8 12-9 14 7" stroke="#4aa043" stroke-width="7"/><path d="M-10 2Q-8-5 0-5" stroke="#a4dc84" stroke-width="2"/>`,
  redCapsicum: `<path d="M-14 7Q-12-9 0-8 12-9 14 7" stroke="#c92a1e" stroke-width="7"/><path d="M-10 2Q-8-5 0-5" stroke="#ff8f70" stroke-width="2"/>`,
  capsicumBit: `<path d="${box(13, 11, 3)}" ${DARK} transform="translate(1 3)"/><path d="${box(13, 11, 3)}" fill="#4aa043"/><path d="M-3-2h5" stroke="#a4dc84" stroke-width="2.2"/>`,
  bean: `<path d="M-14 2Q0-5 14 2" stroke="#000" opacity=".15" stroke-width="8" transform="translate(1 3)"/><path d="M-14 2Q0-5 14 2" stroke="#4f9a3d" stroke-width="8"/><path d="M-9-1Q0-4 9-1" stroke="#a7d680" stroke-width="2"/>`,
  drumstick: `<path d="M-26 0H26" stroke="#000" opacity=".16" stroke-width="13" transform="translate(2 5)"/><path d="M-26 0H26" stroke="#6b8f3c" stroke-width="13"/><path d="M-22-3H22M-22 3H22" stroke="#b2cc7c" stroke-width="2"/>`,
  floret: `<path d="M0 6l-4 16h9z" fill="#dfe3b0"/><path d="M-20 4C-26-8-14-16-8-15-4-25 10-24 12-15 24-14 26 0 18 6 8 14-12 14-20 4z" ${DARK} transform="translate(2 5)"/><path d="M-20 4C-26-8-14-16-8-15-4-25 10-24 12-15 24-14 26 0 18 6 8 14-12 14-20 4z" fill="#fff3cf"/><path d="M-12-4h0M-3-11h0M8-10h0M14-2h0M2-1h0M-5 5h0" stroke="#e8c77a" stroke-width="5"/>`,
  potato: `${both("M-15-2C-15-13 0-15 8-12 17-9 17 6 10 11 0 15-14 12-15-2z", "#edbd4e", 2, 5)}<path d="M-7-6q6-4 12-2" stroke="#ffe39a" stroke-width="3.4"/>`,
  pumpkin: `${both(box(32, 28, 8), "#d5681a", 3, 5)}<path d="${box(26, 21, 7)}" fill="#f39331" transform="translate(-1 -2)"/><path d="M-8-6q7-4 13-1" stroke="#ffc47a" stroke-width="3.4"/>`,
  gourd: `${both(box(28, 24, 7), "#9dbb6c", 2, 5)}<path d="${box(23, 18, 6)}" fill="#e4efc3" transform="translate(-1 -1.5)"/>`,
  mushroom: `<path d="M-6 0h12l-1 15q-5 4-10 0z" fill="#ead7b5"/>${both("M-20 2C-20-14-9-19 0-19 9-19 20-14 20 2 12 6-12 6-20 2z", "#a8713a", 2, 4)}<path d="M-12-6Q-6-13 3-13" stroke="#dcae74" stroke-width="3.4"/>`,
  avocado: `${both("M-9-26C6-30 16-6 13 10 9 26-9 26-13 12-17-4-18-22-9-26z", "#4b7a2c", 2, 5)}<path d="M-8-21C4-23 11-5 9 8 6 20-6 20-9 10-13-3-14-19-8-21z" fill="#d6e283"/>`,
  mango: `${both(box(27, 25, 6), "#e88a0c", 2, 5)}<path d="${box(22, 19, 5)}" fill="#ffb92e" transform="translate(-1 -2)"/>`,
  mangoSlice: `${both("M-14-58C10-60 22-20 18 14 14 44-4 62-16 56-26 20-28-40-14-58z", "#e88a0c", 3, 7)}<path d="M-12-51C6-50 15-16 12 13 9 36-3 52-12 49-20 16-21-36-12-51z" fill="#ffb92e"/><path d="M-10-30Q2-10 0 24" stroke="#ffd877" stroke-width="5"/>`,
  banana: `<path d="M-26 7Q0-20 28 4" stroke="#000" opacity=".15" stroke-width="25" transform="translate(3 6)"/><path d="M-26 7Q0-20 28 4" stroke="#f8d978" stroke-width="25"/><path d="M-22 6Q0-15 24 4" stroke="#d9a63c" stroke-width="3" stroke-dasharray="2 7"/>`,
  cashew: `<path d="M-9 5A11 11 0 0 1 9 5" stroke="#000" opacity=".15" stroke-width="9" transform="translate(1 3)"/><path d="M-9 5A11 11 0 0 1 9 5" stroke="#f3dcae" stroke-width="9"/>`,
  peanut: `<ellipse rx="8" ry="5.5" ${DARK} cx="1" cy="3"/><ellipse rx="8" ry="5.5" fill="#c9833f"/><path d="M-4-1.500h5" stroke="#f0be84" stroke-width="2.2"/>`,
  cardamom: `<ellipse rx="10" ry="5.5" fill="#8fae54"/><path d="M-7 0H7M-5-2.500H5" stroke="#5f7d30" stroke-width="1.3"/>`,
  clove: `<path d="M-7 0H5" stroke="#5a2f1a" stroke-width="3.4"/><path d="M6 0h0" stroke="#5a2f1a" stroke-width="7"/>`,
  cinnamon: `<path d="M-24 0H24" stroke="#000" opacity=".15" stroke-width="12" transform="translate(2 4)"/><path d="M-24 0H24" stroke="#8a4a22" stroke-width="12"/><path d="M-22-2H22" stroke="#c07a45" stroke-width="2.6"/>`,
  garlic: `<path d="${"M-6 3Q-7-6 0-8 7-6 6 3 0 7-6 3z"}" fill="#fff1cf" stroke="#d9a856" stroke-width="2"/>`,
  penne: `<path d="M-19 0H19" stroke="#000" opacity=".2" stroke-width="15" stroke-linecap="butt" transform="translate(2 5)"/><path d="M-17-7.500H22L17 7.500H-22z" fill="#f3b45a"/><path d="M-16-3.500H17M-18 .5H15M-20 4H13" stroke="#d98a34" stroke-width="1.4"/><path d="M22-7.500L17 7.5" stroke="#9c4a1a" stroke-width="3.6"/>`,
  macaroni: `<path d="M-9 5A10 10 0 0 1 9 5" stroke="#b97a2a" stroke-width="10"/><path d="M-9 5A10 10 0 0 1 9 5" stroke="#f8d487" stroke-width="7.5"/>`,
  gatta: `<circle r="16" ${DARK} cx="2" cy="4"/><circle r="16" fill="#d8962c"/><circle r="12.5" fill="#f3c25a"/><path d="M-4-4h0M5-2h0M-2 5h0M4 6h0" stroke="#b06f1c" stroke-width="2.6"/>`,
  falafel: `<circle r="29" ${DARK} cx="4" cy="7"/><circle r="29" fill="#7f4a1b"/><circle r="24" fill="#a4662a" cx="-1.5" cy="-2.5"/><path d="M-11-9h0M3-14h0M12-3h0M-3 1h0M8 9h0M-13 6h0" stroke="#d29a55" stroke-width="5"/><path d="M-5-4h0M6 3h0M-8 13h0" stroke="#5c8a34" stroke-width="4"/>`,
  tofu: `${both(box(34, 30, 4), "#a8611c", 3, 6)}<path d="${box(28, 23, 4)}" fill="#f1c983" transform="translate(-1 -2)"/><path d="M-9-6h9M2 5h6" stroke="#d99c4e" stroke-width="3"/>`,
  cabbage: `<path d="M-16 4Q-5-9 4 1T18-3" stroke="#a9cf82" stroke-width="6"/><path d="M-14 2Q-4-7 4 0" stroke="#eaf6d2" stroke-width="2"/>`,
  lettuce: `${both("M-38 4C-46-14-28-24-20-22-14-36 8-36 14-27 32-32 44-12 37 2 42 20 20 28 10 24-4 34-22 28-24 21-34 22-40 14-38 4z", "#5fae48", 3, 6)}<path d="M-26 6Q-4-6 26-6M-8 1l-8-13M8-4l4-13M0 0l6 14" stroke="#c5e89d" stroke-width="3"/>`,
  makhana: `<path d="M-15-2C-19-13-6-19 1-15 11-19 20-9 15 1 18 12 6 18-2 14-13 17-20 7-15-2z" ${DARK} transform="translate(2 5)"/><path d="M-15-2C-19-13-6-19 1-15 11-19 20-9 15 1 18 12 6 18-2 14-13 17-20 7-15-2z" fill="#fff4dc"/><path d="M-6-5q3 5 0 9M4-7q-2 5 3 8" stroke="#e0b987" stroke-width="2.6"/><path d="M-9 7h0M8-3h0M1 8h0" stroke="#d9642c" stroke-width="3"/>`,
  dollop: (colour: string, light: string) => `<path d="M-26 4C-30-14-10-26 6-20 26-20 32 2 20 14 8 26-22 24-26 4z" fill="${colour}"/><path d="M-14 2Q-8-13 8-9 18-4 10 5 2 10-3 3" stroke="${light}" stroke-width="4"/>`,
} as const;

/** The shadow the rim throws on the food. Drawn inside the clip, so it only shows as a thin crescent. */
const crescent = (r: number) => { const ring = (x: number, y: number) => `M${x - r - 4} ${y}a${r + 4} ${r + 4} 0 1 0 ${2 * r + 8} 0a${r + 4} ${r + 4} 0 1 0 ${-2 * r - 8} 0z`; return `<path d="${ring(0, 0)}${ring(11, 14)}" fill="#000" fill-rule="evenodd" opacity=".17"/>`; };
const shine = (r: number, colour: string) => `<path d="M${f(-r * 0.94)} ${f(-r * 0.34)}A${r} ${r} 0 0 1 ${f(-r * 0.34)} ${f(-r * 0.94)}" stroke="${colour}" stroke-width="5"/>`;
/** Something to serve in. `inside` is drawn first and `food` is cut to fit. */
export type Vessel = (food: string, id: string) => string;
export interface Dish { r: number; draw: Vessel }
const round = (r: number, under: string, over: string): Dish => ({ r, draw: (food, id) => `${under}<clipPath id="${id}"><circle r="${r}"/></clipPath><g clip-path="url(#${id})">${food}${crescent(r)}</g>${over}` });
const ground = (r: number, x = 10, y = 15) => `<circle r="${r}" cx="${x}" cy="${y}" fill="#000" opacity=".2"/>`;
export const VESSEL = {
  /** The steel katori in every Indian kitchen. */
  steel: (r = 126): Dish => round(r, `${ground(r + 17)}<circle r="${r + 17}" fill="#e8eaf0"/><circle r="${r + 12}" fill="#c3c8d4"/><circle r="${r + 7}" fill="#8f95a5"/>`, shine(r + 14.5, "#fff")),
  kadhai: (r = 122): Dish => round(r, `${ground(r + 14)}<path d="M${-r - 6}-30c-34-6-34 66 0 60M${r + 6}-30c34-6 34 66 0 60" stroke="#26222d" stroke-width="13"/><circle r="${r + 14}" fill="#26222d"/><circle r="${r + 7}" fill="#45404f"/>`, shine(r + 11, "#8d879a")),
  bowl: (colour: string, rim: string, r = 126): Dish => round(r, `${ground(r + 16)}<circle r="${r + 16}" fill="${rim}"/><circle r="${r + 10}" fill="${colour}"/><circle r="${r + 4}" fill="#000" opacity=".16"/>`, shine(r + 13, "#fff")),
  pan: (r = 126): Dish => round(r, `<path d="M96 96L190 190" stroke="#000" opacity=".2" stroke-width="30" transform="translate(6 12)"/>${ground(r + 14)}<path d="M96 96L200 200" stroke="#26222d" stroke-width="28"/><path d="M118 112L200 194" stroke="#5d5768" stroke-width="5"/><circle r="${r + 14}" fill="#26222d"/><circle r="${r + 8}" fill="#45404f"/>`, shine(r + 11, "#8d879a")),
  /** Flat, so food may reach over the rim. */
  thali: (r = 112): Dish => ({ r, draw: (food) => `${ground(150)}<circle r="150" fill="#e8eaf0"/><circle r="143" fill="#c3c8d4"/><circle r="133" fill="#dfe2ea"/>${shine(146, "#fff")}${food}` }),
  plate: (colour: string, rim: string, r = 112): Dish => ({ r, draw: (food) => `${ground(150)}<circle r="150" fill="${rim}"/><circle r="142" fill="${colour}"/><circle r="112" stroke="#000" opacity=".09" stroke-width="4"/>${shine(145, "#fff")}${food}` }),
  tawa: (r = 118): Dish => ({ r, draw: (food) => `<path d="M100 100L200 200" stroke="#26222d" stroke-width="26"/><path d="M122 116L200 194" stroke="#5d5768" stroke-width="5"/>${ground(148)}<circle r="148" fill="#26222d"/><circle r="139" fill="#393443"/>${shine(143, "#77718a")}${food}` }),
  /** Banana leaf. */
  leaf: (r = 112): Dish => ({ r, draw: (food) => {
    const d = "M-186-84Q-176-122-120-124L132-132Q184-130 188-70L190 74Q186 124 130 126L-128 134Q-184 130-188 82z", veins = Array.from({ length: 10 }, (_, i) => { const x = -158 + i * 32; return `M${x} 2L${x + 24}-118M${x} 2L${x + 24} 120`; }).join("");
    return `<g transform="rotate(-9) scale(.95)"><path d="${d}" fill="#000" opacity=".2" transform="translate(8 14)"/><path d="${d}" fill="#4d9a45"/><path d="${veins}" stroke="#3f8739" stroke-width="3"/><path d="M-187 2H189" stroke="#9fd07c" stroke-width="8"/></g>${food}`;
  } }),
  board: (r = 118): Dish => ({ r, draw: (food) => `<g transform="rotate(-6)"><path d="${box(330, 296, 26)}" fill="#000" opacity=".2" transform="translate(8 14)"/><path d="${box(330, 296, 26)}" fill="#c98a4b"/><path d="M-150-92Q0-104 150-90M-150-30Q-20-20 150-34M-150 40Q10 28 150 44M-150 100Q0 112 150 98" stroke="#b3753a" stroke-width="4"/><circle cx="-138" cy="-120" r="11" fill="#7d4a20"/></g>${food}` }),
};

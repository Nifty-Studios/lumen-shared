// The Medieval theme: a ballad told in pixel art over the course of the day.
//
// Morning: a knight stands under a great green oak playing his harp to the princess high in her
// stone tower (the tower fills the sidebar), a baby dragon at his feet. Afternoon: he is wounded
// and still playing, she still watching, the dragon grown. Golden hour: the oak has turned gold,
// his cape is in holes and half his helm is broken away, and the dragon is full grown, lying
// behind him. Night: nobody is left; a long cloth hangs from her window to the ground and the
// plants are burning under the dimmed gold of the oak. The small hours: the colour has gone out
// of the world, the tower is mouldy, the oak has withered, the knight lies stabbed beside it
// with his harp, and the dragon is bones at the far end of the page.
//
// See docs/medieval-theme.md for how the art is made and how it is put on screen.
//
// Everything is painted on a grid of square pixels (`Pix`) with stepped ramps lit from the upper
// left (shadows lean blue, lights lean warm), then lit again for the hour: a grade for each part
// of the day, and firelight at night. Fire, candlelight and blood keep their own colours. What
// moves swaps whole frames (flames, flags, grass, the strumming hand) or steps a pixel at a time
// (leaves, notes, embers, birds), so nothing is ever drawn between pixels.

import { hex, mix, toHex, type Rgb } from "../ambient/color";
import { dayPart, halo, pattern, rng, SCENE_PANEL_WIDTH, type DayPart, type Paint } from "./kit";
import { Pix, ramp, shade, threshold, type Fill, type Pt } from "./pixel";

/** Drawing units per pixel. */
const U = 2;

// ---- palette: ramps run dark to light ------------------------------------------------------

const INK = "#140f1a";
const VOID = "#07060b";
const STONE = ["#1c1b27", "#2c2b3b", "#414053", "#5b5b6d", "#7b7a89", "#9e9ca5", "#c4c0bb"];
const SLATE = ["#141a2b", "#212b45", "#323f61", "#475a7f", "#677ea1"];
const GRASS = ["#0f2422", "#153a2c", "#1e5434", "#2d7438", "#4d9a3c", "#84c04a", "#c2df6e"];
const LEAF = ["#0d2220", "#12362a", "#1b5031", "#2a6c36", "#47903a", "#79b346", "#b8d868"];
const AUTUMN = ["#2a1410", "#4e2214", "#7e3818", "#b4561c", "#d88426", "#f0b445", "#f8dc7a"];
const BARK = ["#1a1210", "#2d1f19", "#483126", "#634534", "#835e46", "#a58163"];
const STEEL = ["#151a26", "#28324a", "#43506c", "#66768f", "#93a3b6", "#c6d2dc", "#eef4f8"];
const BLUE = ["#0f1538", "#1c2963", "#2c4296", "#4664c2", "#6f90e2"];
const GOLD = ["#3c2208", "#6c4410", "#a8701c", "#d8a330", "#f5d466", "#fff2b0"];
const WOOD = ["#1f120d", "#3a2116", "#5a3520", "#7d4f2c", "#a26f3c"];
const LINEN = ["#3a3440", "#6a6270", "#a59ca0", "#d6cec4", "#f4efe6"];
const BLOOD = ["#4a070c", "#7e0f16", "#b41a20", "#e0342e"];
const SCALE = ["#2a0a14", "#55111f", "#8a1c26", "#bd3330", "#e0603e", "#f59a5a"];
const BELLY = ["#6e3f1c", "#b07a34", "#e2b860", "#f6dc94"];
const WING = ["#2a0814", "#4e1022", "#76192e", "#9a2a40"];
const BONE = ["#3a3530", "#6e665a", "#a89e8c", "#d8d0bc", "#f2ecdc"];
const FIRE = ["#5a1206", "#b0300a", "#e8601a", "#ffa02c", "#ffd65c", "#fff6cc"];
const SMOKE = ["#2a2830", "#423e48", "#5e5964", "#7e7884"];
const MOLD = ["#161b15", "#222b1f", "#303c2a", "#425036"];
/** Pale cloth under the moon: kept out of the night grade so it shows. */
const MOONLIT = ["#363c54", "#5d6684", "#959fbb", "#c5cde0", "#eaeef8"];
/** Leaves burning: charred, with the fire eating along their edges. */
const CHAR = ["#0e0808", "#1c0f0c", "#2e1610", "#452014"];
const BLOOMS = ["#f2efe6", "#f5d055", "#a77ad8", "#d8402c", "#7aa6ee"];
const CROW = ["#0c0a10", "#2a2733", "#4a4658", "#7a7590"];
const SKIN = ["#4a2418", "#7a3e2a", "#b06a48", "#dc9a72", "#f4c4a0"];
const HAIR = ["#1e120c", "#3a2214", "#5e3a1e", "#86572c"];
/** The oak at golden hour, and (dimmed) all night. */
const GOLDLEAF = ["#2a1606", "#4e2a08", "#80480e", "#b87618", "#e0a42c", "#f6cc52", "#fff0a0"];
/** A bay horse, and its black mane and tail. */
const HORSE = ["#1c100c", "#3a2014", "#5c341e", "#80502c", "#a87040", "#c89060"];
const MANE = ["#0e0808", "#1e1210", "#34201a"];
const FUR = ["#3a3028", "#6a5a48", "#a08a70", "#d4c0a0", "#f0e4cc"];
const SHROOM = ["#4a1010", "#8a1c18", "#c8382a", "#f0e8d8"];
const DRAGON_INK = "#1a0a10";

// ---- light for the hour ----------------------------------------------------------------------

type Grade = (c: string) => string;

/** How the light of each part of the day falls on the art. */
function grader(part: DayPart): Grade {
  const memo = new Map<string, string>();
  const tone = (c: Rgb): Rgb => {
    const l = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
    switch (part) {
      case "morning": {
        // Early sun: rose in the light, a misty blue in the shade.
        const t = mix(c, hex(l > 0.45 ? "#ffd2b4" : "#263866"), Math.abs(l - 0.45) * 0.3);
        return [t[0] * 0.95 + 4, t[1] * 0.94 + 4, t[2] * 0.96 + 8];
      }
      case "afternoon": {
        // High sun: clear and a little warm, the shade a little blue.
        const t = mix(c, hex(l > 0.5 ? "#fff0d2" : "#2a3560"), Math.abs(l - 0.5) * 0.2);
        return [t[0] * 1.02 + 2, t[1] + 2, t[2] * 0.95 + 2];
      }
      case "golden": {
        // The sun low in the west: everything gilded, the shade long and violet.
        const t = mix(c, hex(l > 0.38 ? "#ffaa48" : "#3c1c4e"), Math.abs(l - 0.38) * 0.55 + 0.12);
        return [t[0] * 1.05, t[1] * 0.92, t[2] * 0.78];
      }
      case "night": {
        // Moonlight drains the colour; only the fires give it back.
        const g = l * 255;
        const t = mix(c, [g, g, g], 0.55);
        return [t[0] * 0.34 + 8, t[1] * 0.4 + 10, t[2] * 0.6 + 22];
      }
      case "midnight": {
        // Grey, as if the colour had gone out of the world.
        const v = 12 + Math.pow(l, 0.9) * 150;
        return [v * 0.97, v * 0.98, v * 1.03];
      }
    }
  };
  return (c) => {
    let out = memo.get(c);
    if (!out) memo.set(c, (out = toHex(tone(hex(c)))));
    return out;
  };
}

interface Light {
  x: number;
  y: number;
  r: number;
}

/** Firelight on everything near the flames, in stepped, dithered bands like painted light. */
const FIRELIT = ["#2c1410", "#4c2216", "#723419", "#9c4c20", "#c86c2a", "#ec9a3c"].map(hex);

function firelight(px: Pix, fires: readonly Light[], ox: number, oy: number) {
  px.map((col, x, y) => {
    let k = 0;
    for (const f of fires) {
      const d = Math.hypot(x + ox - f.x, (y + oy - f.y) * 1.2) / f.r;
      if (d < 1) k = Math.max(k, (1 - d) * (1 - d));
    }
    if (k < 0.04) return col;
    const level = Math.min(3, Math.floor(k * 3.6));
    if (level <= 0) return col;
    const c = hex(col);
    const lum = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
    const lit = FIRELIT[Math.min(FIRELIT.length - 1, Math.floor(lum * 6) + level)]!;
    return toHex(mix(c, lit, [0, 0.45, 0.75, 1][level]!));
  });
}

// ---- the drawing kit -------------------------------------------------------------------------

interface Ctx {
  p: Paint;
  part: DayPart;
  r: () => number;
  grade: Grade;
  /** Fires lighting this drawing, in its pixels. */
  fires: Light[];
  animated: boolean;
  /** Drawing units per pixel. */
  u: number;
  /** The three flicker frames every fire in the drawing paints into (see `flames`). */
  flick?: Pix[] | undefined;
}

function ctx(p: Paint, seed: number, u = U): Ctx {
  const part = dayPart(p.look);
  return { p, part, r: rng(seed), grade: grader(part), fires: [], animated: p.look.animated, u };
}

/** A fixed pseudo-random number per pixel, for texture that doesn't crawl between redraws. */
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A fill that picks a ramp step per column from `x0` (a lit side and a shadow side). */
const cols =
  (pal: readonly string[], x0: number, steps: readonly number[]): Fill =>
  (x) =>
    pal[steps[clampI(x - x0, 0, steps.length - 1)]!]!;

/** The same, per row from `y0`. */
const rows =
  (pal: readonly string[], y0: number, steps: readonly number[]): Fill =>
  (_x, y) =>
    pal[steps[clampI(y - y0, 0, steps.length - 1)]!]!;

/** A sprite drawn as rows of characters, each standing for a colour in `key` (others are empty). */
function grid(lines: readonly string[], key: Record<string, string>): Pix {
  const px = new Pix(Math.max(...lines.map((l) => l.length)), lines.length);
  lines.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      const c = key[line[x]!];
      if (c) px.set(x, y, c);
    }
  });
  return px;
}

/** Lights a layer for the hour (and the fires) and writes it out with its top-left at (ox, oy). */
function out(c: Ctx, px: Pix, ox = 0, oy = 0, attrs = "", grade = c.grade): string {
  lightUp(c, px, ox, oy, grade);
  return px.svg(ox * c.u, oy * c.u, c.u, attrs);
}

function lightUp(c: Ctx, px: Pix, ox = 0, oy = 0, grade = c.grade) {
  px.map(grade);
  if (c.fires.length) firelight(px, c.fires, ox, oy);
}

/** Night on the golden oak: dimmed, but the gold still shows. */
function dimGold(): Grade {
  const memo = new Map<string, string>();
  return (col) => {
    let o = memo.get(col);
    if (!o) {
      const [r, g, b] = hex(col);
      memo.set(col, (o = toHex([r * 0.46 + 8, g * 0.38 + 8, b * 0.3 + 20])));
    }
    return o;
  };
}

/** The characters are out at this hour (the knight, the princess, the dragon). */
const awake = (part: DayPart) => part === "morning" || part === "afternoon" || part === "golden";

/** A layer that keeps its own light: fire, candlelight, blood. */
const glow = (c: Ctx, px: Pix, ox = 0, oy = 0, attrs = "") => px.svg(ox * c.u, oy * c.u, c.u, attrs);

/**
 * Pictures of one thing that take turns (a flame, a flag, grass in the wind): `period` seconds
 * for the round, which should split into tenths per picture so the turns meet exactly. Two,
 * three or four pictures; when the art is still, only the first shows.
 */
function frames(c: Ctx, pics: Pix[], ox: number, oy: number, period: number, delay = 0, lit = true): string {
  const write = (px: Pix) => (lit ? out(c, px, ox, oy) : glow(c, px, ox, oy));
  if (!c.animated) return write(pics[0]!);
  const cls = pics.length === 4 ? "px-f4" : pics.length === 3 ? "px-f3" : "px-f2";
  return pics.map((px, i) => `<g${c.p.move(cls, undefined, delay + turnAt(i, pics.length, period), period)}>${write(px)}</g>`).join("");
}

/**
 * The delay that makes picture `i` of `n` show `i`-th in the round. `move` writes delays
 * negative (the round has already run that long), so picture i shows when its round reaches
 * the start again: after (n - i) / n of the period. Counting up instead plays them backwards
 * (the snowman came down a ball at a time).
 */
const turnAt = (i: number, n: number, period: number) => (((n - i) % n) * period) / n;

/** Something that drifts off and fades, a pixel at a time (notes, embers, smoke, leaves, sleep). */
function drift(c: Ctx, body: string, dx: number, dy: number, duration: number, delay: number, cls = "rise"): string {
  if (!c.animated) return "";
  const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / c.u));
  return `<g${c.p.move(`px-${cls}`, undefined, delay, duration, `--dx:${dx}px;--dy:${dy}px;--n:${steps}`)}>${body}</g>`;
}

/** A whole layer nudged a pixel back and forth by the wind (leaves, ivy, banners). */
function nudge(c: Ctx, body: string, period: number, delay: number, dx = 1, dy = 0): string {
  if (!c.animated) return body;
  return `<g${c.p.move("px-nudge", undefined, delay, period, `--nx:${dx * c.u}px;--ny:${dy * c.u}px`)}>${body}</g>`;
}

// ---- small sprites ---------------------------------------------------------------------------

const FIRE_KEY = { "1": FIRE[1]!, "2": FIRE[2]!, "3": FIRE[3]!, "4": FIRE[4]!, "5": FIRE[5]! };
const FLAME = [
  ["....4..", "...43..", "..343..", "..4542.", ".23452.", ".234532", "1235542", "1235542", "1234432", ".12332.", "..1111."],
  ["..4....", "..34...", "..343..", ".2454..", ".23452.", ".235432", "1235542", "1234542", "1234432", ".12321.", "..111.."],
  ["...4...", "...44..", "..3443.", ".24543.", ".235432", "1235532", "1235542", "1234542", "1234432", ".12332.", "..111.."],
];
const SMALL_FLAME = [
  ["..4..", ".343.", ".343.", "23432", "23542", "12321", ".111."],
  [".4...", ".34..", ".343.", "23442", "23542", "12321", ".111."],
  ["...4.", "..43.", ".343.", "24432", "23542", "12321", ".111."],
];
const NOTE = ["..##.", "..#.#", "..#..", "..#..", "###..", "###..", ".#..."];
const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];
const ZED = ["####", "..#.", ".#..", "####"];
const BIRD = [
  ["#...#", ".#.#.", "..#.."],
  [".....", ".###.", "#.#.#"],
];
const CROW_SPRITE = [
  "...ooo......",
  "..o2121o....",
  "bbo1w111o...",
  "..oo11111o..",
  "....o112111o",
  "....o1121111oo",
  ".....o11111o.",
  "......l..l...",
];
const PRINCESS = [
  "...j.j.j..",
  "...jiiiij.",
  "..yYYYYYy.",
  ".zyYYKKKKy",
  ".zyYKKKeKk",
  ".zyYKKKKKK",
  ".zyykKKmk.",
  ".zyyykkk..",
  "zzyyQPPPQ.",
  "zyyQPPPPPQ",
  "zyQQPKKPPQ",
  "zyRQQkkQQR",
  "zzSRRRRRRS",
];
const PUMPKIN = ["...g...", ".ooooo.", "o12321o", "o1e2e1o", "o12m21o", ".ooooo."];

const flame = (i: number, small = false) => grid((small ? SMALL_FLAME : FLAME)[i]!, FIRE_KEY);
const glyph = (lines: readonly string[], color: string) => grid(lines, { "#": color });

// ---- the ground ------------------------------------------------------------------------------

function grassFor(c: Ctx): readonly string[] {
  if (c.part === "midnight") return ["#141511", "#1f2119", "#2d3024", "#3d4130", "#51553e", "#686b4f", "#7f8160"];
  if (c.p.look.season === "autumn") return ["#1f2418", "#2f3a1e", "#4a5424", "#6b6c2c", "#8f8a36", "#b8a648", "#d8c66c"];
  return GRASS;
}

/** The meadow from `top(x)` down: a lit edge, then grass that deepens, with a little texture. */
function meadow(c: Ctx, px: Pix, top: (x: number) => number, x0 = 0, x1 = px.w) {
  const pal = grassFor(c);
  for (let x = Math.max(0, x0); x < Math.min(px.w, x1); x++) {
    const t = Math.round(top(x));
    for (let y = Math.max(0, t); y < px.h; y++) {
      const d = y - t;
      const v = d === 0 ? 0.86 : d === 1 ? 0.74 : 0.66 - d * 0.04;
      let i = Math.round(v * (pal.length - 1));
      const h = hash(x, y) % 23;
      if (h === 0) i++;
      else if (h === 1 || (d > 1 && h === 2)) i--;
      px.set(x, y, pal[clampI(i, 0, pal.length - 1)]!);
    }
  }
  if (c.p.look.snow)
    for (let x = Math.max(0, x0); x < Math.min(px.w, x1); x++) {
      const t = Math.round(top(x));
      for (let y = t; y < Math.min(px.h, t + 2 + (hash(x, 3) % 2)); y++) px.set(x, y, y === t ? "#f4f7fb" : "#c9d3e3");
    }
  else if (c.p.look.rain)
    // Puddles in the grass, the sky caught along their near edge.
    for (let x = Math.max(0, x0) + 6 + (hash(x0, 5) % 24); x < Math.min(px.w, x1) - 12; x += 34 + (hash(x, 9) % 30)) {
      const w = 6 + (hash(x, 11) % 7);
      const t = Math.round(top(x + w / 2));
      for (let i = 0; i < w; i++) {
        const edge = i === 0 || i === w - 1;
        px.set(x + i, t, edge ? "#3a4a5e" : i < w / 3 ? "#9fb6d4" : "#5a7090");
        if (!edge) px.set(x + i, t + 1, i === 1 || i === w - 2 ? "#2c3a4c" : "#3e5068");
      }
    }
}

/** A tuft of grass blades standing on (x, y), leaning `lean` pixels at the tip. */
function tuft(px: Pix, x: number, y: number, h: number, lean: number, pal: readonly string[]) {
  for (let i = -1; i <= 1; i++) {
    const bh = h - Math.abs(i);
    for (let k = 0; k < bh; k++) px.set(x + i + (k >= bh - 1 ? lean : 0) + (i && k >= bh - 2 ? i : 0), y - 1 - k, pal[k === bh - 1 ? 5 : 4]!);
  }
}

/** Grass along an edge, in two wind frames, as a few groups so the gusts travel. */
function windGrass(c: Ctx, w: number, top: (x: number) => number, every: number, seed: number, from = 0, to = w): string {
  const r = rng(seed);
  const pal = grassFor(c);
  const groups = 3;
  let lo = Infinity;
  let hi = -Infinity;
  for (let x = 0; x < w; x++) {
    lo = Math.min(lo, Math.round(top(x)));
    hi = Math.max(hi, Math.round(top(x)));
  }
  const y0 = lo - 8;
  const bh = hi - y0 + 2;
  const pics: Pix[][] = Array.from({ length: groups }, () => [new Pix(w, bh), new Pix(w, bh)]);
  for (let x = from + 2; x < to - 2; x += every + Math.floor(r() * every)) {
    const g = Math.min(groups - 1, Math.floor(((x - from) / Math.max(1, to - from)) * groups));
    const tall = 3 + Math.floor(r() * 3);
    const y = Math.round(top(x)) + 1 - y0;
    tuft(pics[g]![0]!, x, y, tall, 0, pal);
    tuft(pics[g]![1]!, x, y, tall, 1, pal);
  }
  return pics.map((pair, i) => frames(c, pair, 0, y0, 2.4, i * 0.4)).join("");
}

/** Flowers in the grass: a stem and a bloom; withered stalks in the small hours. */
function flowers(c: Ctx, px: Pix, top: (x: number) => number, from: number, to: number, every: number, seed: number) {
  const r = rng(seed);
  const pal = grassFor(c);
  for (let x = from; x < to; x += every + Math.floor(r() * every)) {
    const y = Math.round(top(x)) - 1;
    const tall = 2 + Math.floor(r() * 2);
    for (let k = 0; k < tall; k++) px.set(x, y - k, pal[3]!);
    if (c.part === "midnight") px.set(x + 1, y - tall + 1, pal[2]!);
    else {
      const bloom = BLOOMS[Math.floor(r() * BLOOMS.length)]!;
      px.set(x, y - tall, bloom);
      if (r() > 0.5) px.set(x + 1, y - tall + 1, bloom);
    }
  }
}

type Bush = "leaf" | "burning" | "burnt";

/**
 * A round bush standing on (cx, by), lit from the upper left. A burning one is charred, with the
 * fire eating along its edges: those pixels go in `embers`, which keeps its own light.
 */
function bush(c: Ctx, px: Pix, cx: number, by: number, w: number, h: number, state: Bush = "leaf", embers?: Pix) {
  const left = cx - w / 2;
  const top = by - h;
  if (state === "burning") {
    const g = new Pix(px.w, px.h);
    puffs(g, CHAR, cx, by - h * 0.5, w / 2, h * 0.5, (y) => 1.1 - ((y - top) / h) * 0.6, Math.round(cx * 3 + w), 3);
    px.stamp(g, 0, 0);
    if (embers)
      for (let x = Math.floor(left); x < left + w; x++)
        for (let y = Math.floor(top) - 1; y < by; y++) {
          if (!g.get(x, y)) continue;
          // The burning edge along the top, and sparks of fire inside.
          if (!g.get(x, y - 1) || hash(x, y) % 11 === 0) embers.set(x, y, FIRE[!g.get(x, y - 1) ? 3 : 2]!);
          if (!g.get(x, y - 1) && g.get(x, y + 1)) embers.set(x, y + 1, FIRE[1]!);
          if (!g.get(x, y - 1)) break;
        }
    return;
  }
  if (state === "burnt") {
    // Charred sticks where the bush was.
    const r = rng(Math.round(cx * 7 + w));
    for (let i = 0; i < 5; i++) {
      const sx = left + 2 + (i / 4) * (w - 4);
      px.line(sx, by, sx + (r() - 0.5) * 4, by - h * (0.4 + r() * 0.6), 1, BARK[1 + (i % 2)]!);
    }
    px.rect(Math.round(left), by - 1, w, 1, SMOKE[0]!);
    return;
  }
  const pal = c.p.look.season === "autumn" ? AUTUMN : LEAF;
  const g = new Pix(px.w, px.h);
  puffs(g, pal, cx, by - h * 0.5, w / 2, h * 0.5, (y) => 1.15 - ((y - top) / h) * 0.5, Math.round(cx * 3 + w), 3);
  shadowEdge(g, pal[0]!);
  px.stamp(g, 0, 0);
  if (c.p.look.snow) {
    const snowy = new Pix(px.w, px.h);
    for (let x = Math.floor(left); x < left + w; x++)
      for (let y = Math.floor(top) - 1; y < by; y++)
        if (px.get(x, y)) {
          snowy.set(x, y, "#f2f6fb");
          break;
        }
    px.stamp(snowy, 0, 0);
  }
}

// ---- fire ------------------------------------------------------------------------------------

/**
 * A fire burning on (cx, by). Its flames go into the drawing's three flicker frames, each fire
 * starting at its own frame so they don't flicker alike; `flames` writes them out (one layer per
 * frame for every fire, not three per fire). Embers and smoke rise from it here.
 */
function fire(c: Ctx, cx: number, by: number, small: boolean, seed: number, w: number, h: number): string {
  const r = rng(seed);
  c.flick ??= [new Pix(w, h), new Pix(w, h), new Pix(w, h)];
  const main = [0, 1, 2].map((i) => flame((i + seed) % 3, small));
  const fw = main[0]!.w;
  const fh = main[0]!.h;
  const side = small ? [] : [0, 1, 2].map((i) => flame((i + seed + 1) % 3, true));
  c.flick.forEach((frame, i) => {
    if (side.length) frame.stamp(side[i]!, Math.round(cx - fw / 2) - 3, by - side[i]!.h);
    frame.stamp(main[i]!, Math.round(cx - fw / 2), by - fh);
  });
  let s = "";
  if (!c.animated) return s;
  // Embers: single sparks stepping up and fading.
  for (let i = 0; i < (small ? 1 : 2); i++) {
    const spark = new Pix(1, 1).set(0, 0, i % 2 ? FIRE[4]! : FIRE[3]!);
    s += drift(c, glow(c, spark, Math.round(cx + (r() - 0.5) * fw), by - fh + 2), Math.round((r() - 0.5) * 14) * 2, -Math.round(18 + r() * 18) * 2, 1.6 + r() * 1.4, r() * 2, "ember");
  }
  // Smoke: grey puffs rising slowly.
  for (let i = 0; i < 1; i++) {
    const puff = new Pix(4, 3);
    puff.ellipse(2, 1.5, 2, 1.5, (x, y) => (threshold(x, y) > 0.35 ? SMOKE[2 + ((x + y) % 2)]! : null));
    s += drift(c, out(c, puff, Math.round(cx - 2 + (r() - 0.5) * 4), by - fh - 3), Math.round(4 + r() * 8) * 2, -Math.round(24 + r() * 14) * 2, 3.6 + r() * 2, r() * 3.5, "smoke");
  }
  return s;
}

/** Every fire's flames in the drawing, flickering through three frames. */
function flames(c: Ctx): string {
  if (!c.flick) return "";
  const pics = c.flick;
  c.flick = undefined;
  return frames(c, pics, 0, 0, 0.6, 0, false);
}

// ---- the knight ------------------------------------------------------------------------------

type KnightState = "fine" | "wounded" | "battered";
/** Playing his harp, on guard with his sword, or dancing (hands held out, or one raised for her twirl). */
type KnightPose = "harp" | "guard" | "hands" | "lift";

/** Where the harp's neck runs, for the tops of its strings. */
function neckAt(x: number): number {
  const pts: Pt[] = [
    [4.5, 18],
    [7.5, 16],
    [11.3, 16.8],
    [15, 20.6],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    if (x <= bx) return ay + ((x - ax) / (bx - ax)) * (by - ay);
  }
  return pts[pts.length - 1]![1];
}

/**
 * The knight on his feet, facing left toward her tower, playing his harp. Wounded by the
 * afternoon; by golden hour his cape is in holes and half his helm is broken away, so you see
 * his face. Wounds go in `blood` (they keep their red at every hour).
 */
function knightStanding(state: KnightState, pose: KnightPose = "harp"): { body: Pix; hands: Pix[]; blood: Pix } {
  const k = new Pix(40, 60);
  const S = STEEL;
  const B = BLUE;
  const battered = state === "battered";
  const guard = pose === "guard";
  const dancing = pose === "hands" || pose === "lift";
  // His cape, behind him from the shoulders to the calves, falling in folds.
  k.poly(
    [
      [21, 20],
      [28, 20],
      [31.5, 30],
      [33.5, 43],
      [35.5, 56],
      [32.5, 54.5],
      [30, 57],
      [27, 54.5],
      [24, 56.5],
      [21.5, 54],
    ],
    (x, y) => {
      if (x < 25) return B[0]!;
      const f1 = 27 + Math.floor((y - 20) / 12);
      const f2 = 30 + Math.floor((y - 26) / 13);
      return x === f1 || x === f2 ? B[1]! : x === f1 + 1 ? B[3]! : B[2]!;
    },
  );
  // The far leg in shadow, then the near one; knees capped; sabatons pointing left.
  k.rect(21, 44, 4, 12, cols(S, 21, [3, 3, 2, 1]));
  k.rect(14, 44, 5, 12, cols(S, 14, [5, 5, 4, 3, 2]));
  k.rect(21, 46, 4, 3, cols(S, 21, [4, 4, 3, 2]));
  k.rect(14, 46, 5, 3, cols(S, 14, [6, 6, 5, 4, 3]));
  k.set(16, 49, S[2]!).set(17, 49, S[2]!).set(22, 49, S[1]!);
  k.poly(
    [
      [19, 56],
      [25.5, 56],
      [26, 60],
      [17.5, 60],
    ],
    rows(S, 56, [3, 3, 2, 1]),
  );
  k.poly(
    [
      [13, 56],
      [19, 56],
      [19.5, 60],
      [8.5, 60],
      [9, 58],
    ],
    rows(S, 56, [5, 5, 4, 2]),
  );
  // Mail skirt, and the tabard's front panel over it, hemmed in gold.
  k.poly(
    [
      [14, 37],
      [26, 37],
      [28, 46],
      [12, 46],
    ],
    (x, y) => ((x + y) % 2 ? S[2]! : S[3]!),
  );
  k.rect(15, 37, 9, 9, cols(B, 15, [4, 4, 3, 3, 2, 2, 2, 1, 1]));
  k.rect(15, 45, 9, 1, cols(GOLD, 15, [4, 4, 3, 3, 3, 2, 2, 2, 2]));
  // Breastplate and tabard, with a gold cross.
  k.poly(
    [
      [14, 21],
      [26, 21],
      [27.5, 29],
      [26, 37],
      [14, 37],
      [12.5, 29],
    ],
    cols(S, 12, [4, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1]),
  );
  k.rect(15, 22, 9, 15, cols(B, 15, [4, 4, 3, 3, 2, 2, 2, 1, 1]));
  k.rect(19, 24, 1, 9, GOLD[3]!).rect(16, 27, 7, 1, GOLD[3]!);
  k.set(19, 24, GOLD[4]!).set(16, 27, GOLD[4]!);
  if (battered) {
    // A slash through the tabard, the mail showing in it.
    for (const [x, y] of [
      [21, 40],
      [22, 41],
      [22, 42],
      [23, 43],
    ] as const)
      k.set(x, y, S[2]!).set(x - 1, y, S[3]!);
  }
  k.rect(14, 36, 12, 2, rows(WOOD, 36, [2, 1]));
  k.rect(18, 36, 2, 2, GOLD[3]!).set(18, 36, GOLD[4]!);
  // Shoulders.
  k.ellipse(15, 22.5, 4, 3.2, shade(S, 11, 19.3, 8, 6.4));
  k.ellipse(25.5, 23, 4.5, 3.8, shade(S, 21, 19.2, 9, 7.6));
  // The near arm comes down from the shoulder and across to the strings; the far one reaches up.
  k.rect(24, 25, 4, 6, cols(S, 24, [3, 3, 2, 1]));
  if (pose === "hands") {
    // Dancing, both hands held out to her: the near arm reaching forward past his chest, the
    // far one beside it a little higher, gauntlets open.
    k.rect(6, 30, 20, 3, rows(S, 30, [4, 3, 1]));
    k.set(24, 30, S[5]!).set(25, 30, S[5]!);
    k.line(13, 24.5, 6, 26.5, 2.5, S[2]!);
    k.rect(3, 29, 4, 4, S[4]!).set(3, 29, S[5]!).set(4, 29, S[5]!).rect(3, 32, 4, 1, S[2]!);
    k.rect(3, 25, 3, 3, S[3]!).set(3, 25, S[4]!);
  } else if (pose === "lift") {
    // His far hand raised high and forward for her to twirl under; the near one on his belt.
    k.rect(19, 30, 8, 3, rows(S, 30, [4, 3, 1]));
    k.set(24, 30, S[5]!).set(25, 30, S[5]!);
    k.rect(18, 31, 3, 3, S[4]!).set(18, 31, S[5]!);
    k.taper(
      [
        [13, 24.5],
        [8.5, 18],
        [6.5, 12],
      ],
      2.6,
      2.2,
      S[2]!,
    );
    k.rect(4, 8, 4, 4, S[4]!).set(4, 8, S[5]!).set(5, 8, S[5]!).rect(4, 11, 4, 1, S[2]!);
  } else {
    k.rect(12, 30, 14, 4, rows(S, 30, [4, 4, 3, 1]));
    k.set(24, 30, S[5]!).set(25, 30, S[5]!);
    // On guard, the far arm comes down to the sword's grip instead of up to the strings.
    if (guard) k.line(13, 24.5, 10.5, 28.5, 2.5, S[2]!);
    else k.line(13, 24.5, 9, 25.5, 2.5, S[2]!);
  }
  // The great helm: an eye slit, breaths, rivets, and a gold cross down the face.
  k.rect(12, 7, 13, 13, cols(S, 12, [3, 4, 5, 6, 6, 5, 4, 4, 3, 3, 2, 2, 1]));
  k.rect(13, 6, 11, 1, cols(S, 13, [4, 5, 6, 5, 4, 4, 3, 3, 2, 2, 1]));
  k.rect(12, 19, 13, 1, cols(S, 12, [2, 2, 3, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1]));
  k.rect(12, 11, 8, 1, VOID).rect(12, 12, 5, 1, S[1]!);
  k.rect(15, 13, 1, 6, GOLD[3]!).set(15, 13, GOLD[4]!).rect(14, 15, 3, 1, GOLD[3]!);
  for (const [x, y] of [
    [18, 15],
    [20, 15],
    [18, 17],
    [20, 17],
  ] as const)
    k.set(x, y, VOID);
  k.set(23, 9, S[6]!).set(23, 16, S[4]!);
  // A white plume streaming back (torn short by golden hour).
  k.taper(
    battered
      ? [
          [17.5, 6.5],
          [17.5, 3],
          [20, 1.6],
          [23.5, 2.6],
        ]
      : [
          [17.5, 6.5],
          [17, 2.5],
          [20, 0.8],
          [25, 1.2],
          [28, 4.2],
          [29, 7.5],
        ],
    3.6,
    battered ? 2 : 1.2,
    (x, y) => (y < 2 ? LINEN[4]! : x > 25 ? LINEN[2]! : LINEN[3]!),
  );
  if (battered) {
    // Half the helm broken away: his face shows, turned up to her window.
    const edge = (y: number) => [17, 17, 16, 17, 18, 18, 17, 18, 19, 19, 18, 19, 20, 20][Math.max(0, Math.min(13, y - 6))]!;
    for (let y = 6; y <= 19; y++) {
      const e = edge(y);
      for (let x = 11; x < e; x++) {
        let col: string | null;
        if (y <= 9) col = x < 12 || (y === 6 && x < 14) ? null : HAIR[(x * 3 + y) % 4 === 0 ? 1 : x > e - 3 ? 1 : 2]!;
        else if (x === 11) col = y === 13 ? SKIN[3]! : y === 14 ? SKIN[2]! : null;
        else if (y === 19) col = S[2]!;
        else {
          col = SKIN[x <= 13 ? 3 : x <= e - 2 ? 2 : 1]!;
          if (y >= 17 && (x + y) % 2 === 0) col = HAIR[1]!;
        }
        k.set(x, y, col);
      }
      // The torn edge of the steel catches the light.
      k.set(e, y, y % 3 ? S[6]! : S[5]!);
    }
    k.set(13, 11, HAIR[1]!).set(14, 11, HAIR[1]!).set(15, 11, HAIR[1]!);
    k.set(13, 12, VOID).set(14, 12, "#efe6da");
    k.set(12, 16, SKIN[0]!).set(13, 16, SKIN[1]!);
    k.set(16, 10, HAIR[2]!).set(16, 11, HAIR[1]!);
  }
  k.outline(INK);
  if (battered) {
    // Holes torn through the cape, and a ragged hem.
    for (const [x, y, w, h] of [
      [29, 32, 2, 2],
      [30, 39, 2, 3],
      [29, 46, 2, 2],
      [31, 50, 2, 2],
      [33, 44, 1, 2],
    ] as const) {
      for (let j = -1; j <= h; j++)
        for (let i = -1; i <= w; i++) {
          const inside = i >= 0 && i < w && j >= 0 && j < h;
          if (inside) k.set(x + i, y + j, null);
          else if (k.get(x + i, y + j) && BLUE.includes(k.get(x + i, y + j)!)) k.set(x + i, y + j, B[0]!);
        }
    }
    const cape = (x: number, y: number) => {
      const col = k.get(x, y);
      return !!col && (BLUE.includes(col) || col === INK);
    };
    for (const [x, y] of [
      [28, 55],
      [31, 55],
      [33, 54],
      [34, 55],
    ] as const)
      for (const yy of [y, y + 1]) if (cape(x, yy)) k.set(x, yy, null);
  }
  const blood = woundsOf(state);
  if (guard) {
    // His sword planted point-down in front of him, both hands on the grip.
    const sw = new Pix(40, 60);
    sw.rect(9, 35, 2, 24, (x) => (x === 9 ? S[6]! : S[4]!)).set(9, 59, S[5]!).set(10, 59, null);
    sw.rect(5, 33, 10, 2, rows(GOLD, 33, [4, 2])).set(5, 34, GOLD[1]!).set(14, 33, GOLD[3]!);
    sw.rect(9, 26, 2, 7, (_x, y) => WOOD[y % 2 ? 1 : 2]!);
    sw.ellipse(10, 25, 1.7, 1.5, GOLD[4]!).set(9, 24, GOLD[5]!);
    sw.outline(INK);
    k.stamp(sw, 0, 0);
    // The gauntlets round the grip: the far hand above, the near one under it.
    k.rect(8, 27, 5, 2, S[3]!).set(8, 27, S[4]!).set(9, 27, S[4]!);
    k.rect(8, 30, 5, 3, S[4]!).set(8, 30, S[5]!).set(9, 30, S[5]!).rect(8, 32, 5, 1, S[2]!);
    k.set(7, 27, INK).set(7, 28, INK).set(7, 30, INK).set(7, 31, INK).set(7, 32, INK);
    return { body: k, hands: [], blood };
  }
  // Dancing in the mud: no harp, and the mud up his legs.
  if (dancing) return { body: mudOn(k, 50), hands: [], blood };
  // The harp: a gilded neck, a wooden pillar in front, the soundbox against his chest.
  k.taper(
    [
      [4.5, 18],
      [7.5, 16],
      [11.3, 16.8],
      [15, 20.6],
    ],
    2.4,
    2.4,
    rows(GOLD, 15, [4, 4, 4, 3, 3, 3, 2, 2]),
  );
  k.line(4.5, 18.8, 5.6, 40, 2.4, cols(WOOD, 4, [4, 3, 3]));
  k.line(15, 21, 7, 41, 3, (x, y) => WOOD[x + y > 52 ? 1 : 2]!);
  k.set(4, 15, GOLD[4]!).set(5, 15, GOLD[3]!).set(4, 16, GOLD[3]!).set(3, 16, GOLD[4]!);
  for (const x of [7, 9, 11, 13]) {
    const top = Math.round(neckAt(x)) + 2;
    const bottom = Math.floor(21 + 2.5 * (15 - x)) - 1;
    for (let y = top; y < bottom; y++) k.set(x, y, LINEN[4]!);
  }
  // A string snapped, curling loose.
  if (battered) k.set(11, 24, S[2]!).set(11, 25, S[2]!).set(10, 26, LINEN[3]!);
  // The far hand rests high on the strings; the near hand plucks (two places, for the frames).
  k.rect(7, 23, 4, 3, S[4]!).set(7, 23, S[5]!).set(6, 24, INK).rect(7, 26, 4, 1, S[2]!);
  const hands = [30, 32].map((y) => {
    const h = new Pix(40, 60);
    h.rect(8, y, 4, 3, S[4]!).set(8, y, S[5]!).set(9, y, S[5]!).rect(8, y + 3, 4, 1, S[2]!).set(7, y + 1, INK).set(7, y + 2, INK);
    return h;
  });
  return { body: k, hands, blood };
}

/** His wounds, in the knight's 40 x 60 pixels: they keep their red at every hour. */
function woundsOf(state: KnightState): Pix {
  const blood = new Pix(40, 60);
  if (state !== "fine") {
    const spots: [number, number, number][] = [
      // A gash across the chest, soaking into the tabard.
      [21, 25, 3],
      [22, 25, 2],
      [20, 26, 2],
      [21, 26, 3],
      [22, 26, 2],
      [23, 26, 2],
      [21, 27, 2],
      [22, 27, 1],
      [23, 27, 2],
      [22, 28, 2],
      [22, 29, 1],
      [23, 34, 2],
      [23, 35, 1],
      // His arm, cut above the harp.
      [17, 31, 3],
      [16, 31, 2],
      [15, 31, 2],
      [16, 32, 1],
      // The side of his tabard and down his leg.
      [19, 38, 2],
      [19, 39, 2],
      [19, 40, 1],
      [20, 42, 2],
      [15, 49, 2],
      [15, 50, 2],
      [15, 51, 1],
    ];
    if (state === "wounded")
      spots.push(
        // A blow to the helm.
        [14, 9, 3],
        [14, 10, 2],
        [15, 10, 1],
      );
    else
      spots.push(
        [20, 28, 2],
        [21, 28, 3],
        [20, 29, 1],
        [24, 25, 1],
        [17, 40, 3],
        [18, 40, 2],
        [17, 41, 2],
        [17, 42, 1],
        [22, 50, 2],
        [22, 51, 1],
        // A cut across his cheek, and blood in his hair from the blow that broke the helm.
        [15, 13, 3],
        [15, 14, 2],
        [16, 15, 2],
        [16, 16, 1],
        [16, 9, 2],
        [17, 10, 1],
      );
    for (const [x, y, i] of spots) blood.set(x, y, BLOOD[i]!);
  }
  return blood;
}

/** The knight fallen on his back beside the oak, head to the right, a sword standing in his chest. */
function knightFallen(): { body: Pix; blood: Pix } {
  const k = new Pix(58, 24);
  const S = STEEL;
  const B = BLUE;
  // His cape spread under him on the grass, the hem ragged.
  k.rect(9, 21, 42, 2, (_x, y) => (y === 21 ? B[1]! : B[0]!));
  k.rect(33, 20, 18, 1, B[1]!);
  for (const x of [9, 10, 13, 18, 46, 50]) k.set(x, 22, null);
  // The far leg in shadow, mostly behind the near one, whose knee is a little raised.
  k.taper(
    [
      [25, 16.5],
      [9.5, 16],
    ],
    3,
    2.6,
    rows(S, 15, [3, 2, 1]),
  );
  const near = rows(S, 15, [6, 5, 5, 4, 3, 2]);
  k.taper(
    [
      [25, 19],
      [16, 16.8],
    ],
    3.6,
    3.2,
    near,
  );
  k.taper(
    [
      [16, 16.8],
      [7.5, 19],
    ],
    3.2,
    2.8,
    near,
  );
  // Knee cop and the line of the greave.
  k.rect(15, 15, 3, 2, S[6]!).set(15, 16, S[5]!).set(17, 16, S[4]!);
  k.set(11, 18, S[3]!).set(12, 18, S[3]!);
  // Sabatons, the feet fallen outward.
  k.rect(8, 13, 2, 3, cols(S, 8, [3, 2]));
  k.set(7, 13, S[3]!);
  k.rect(4, 18, 3, 3, cols(S, 4, [5, 4, 3]));
  k.rect(2, 17, 3, 2, rows(S, 17, [5, 4])).set(1, 18, S[4]!);
  // Mail at the hips and a belt.
  k.rect(24, 16, 6, 5, (x, y) => ((x + y) % 2 ? S[2]! : S[3]!));
  k.rect(29, 14, 1, 7, WOOD[2]!).set(29, 17, GOLD[3]!);
  // The tabard over his chest with its gold cross, and the steel of his shoulder.
  k.rect(30, 13, 10, 8, rows(B, 13, [4, 4, 3, 3, 2, 2, 1, 1]));
  k.rect(30, 20, 10, 1, GOLD[2]!);
  k.rect(34, 14, 1, 5, GOLD[3]!).rect(32, 15, 5, 1, GOLD[3]!).set(34, 14, GOLD[4]!);
  k.rect(39, 13, 4, 7, cols(S, 39, [5, 6, 4, 3]));
  k.set(39, 13, S[4]!);
  k.rect(42, 15, 2, 5, S[2]!);
  // His helm, fallen back with its face to us, the crown of it toward the tree.
  k.rect(43, 11, 10, 10, rows(S, 11, [6, 6, 5, 5, 4, 4, 3, 3, 2, 2]));
  k.set(43, 11, null).set(52, 11, null).set(43, 20, null).set(52, 20, null);
  k.rect(48, 13, 1, 6, GOLD[2]!);
  k.rect(49, 13, 1, 6, VOID).rect(44, 15, 4, 1, VOID);
  k.set(51, 12, S[6]!).set(51, 19, S[2]!).set(45, 13, S[6]!);
  // The plume trailing from it onto the grass.
  k.rect(53, 13, 1, 5, LINEN[3]!).set(53, 13, LINEN[4]!);
  k.rect(54, 15, 1, 5, LINEN[3]!);
  k.rect(55, 17, 1, 4, LINEN[2]!);
  k.rect(56, 19, 1, 3, LINEN[2]!);
  // His near arm flung out along the ground, the hand open.
  k.rect(27, 21, 12, 2, rows(S, 21, [4, 2]));
  k.rect(23, 21, 4, 2, rows(S, 21, [5, 3])).set(22, 22, S[3]!);
  // The sword standing where it went in: blade, guard, grip, pommel.
  k.rect(34, 6, 1, 7, S[6]!).rect(35, 6, 1, 7, S[4]!);
  k.rect(31, 5, 8, 1, GOLD[3]!).set(31, 5, GOLD[4]!).set(38, 5, GOLD[2]!);
  k.rect(34, 2, 2, 3, (x) => WOOD[x === 34 ? 3 : 2]!);
  k.rect(34, 0, 2, 2, GOLD[3]!).set(34, 0, GOLD[4]!);
  k.outline(INK);
  const blood = new Pix(58, 24);
  for (const [x, y, i] of [
    [33, 13, 3],
    [36, 13, 2],
    [33, 14, 2],
    [36, 14, 3],
    [37, 15, 2],
    [37, 16, 1],
    [36, 17, 2],
    [37, 18, 2],
    [38, 19, 1],
    [37, 20, 2],
    [31, 14, 1],
    [32, 13, 1],
  ] as const)
    blood.set(x, y, BLOOD[i]!);
  return { body: k, blood };
}

/** His harp, fallen onto its pillar in the grass: the scrolled neck up on the left, a string snapped. */
function harpFallen(): Pix {
  const h = new Pix(25, 14);
  // The pillar along the ground.
  h.rect(3, 11, 20, 2, rows(WOOD, 11, [4, 1]));
  h.set(22, 10, WOOD[3]!);
  // The soundbox: a deep slanted box from the top of the neck down to the pillar's far end.
  h.poly(
    [
      [5, 2],
      [8, 1.5],
      [23.5, 10.5],
      [21, 11.5],
    ],
    (x, y) => WOOD[x + y * 2 < 20 ? 4 : x + y * 2 < 30 ? 3 : 2]!,
  );
  h.set(12, 5, VOID).set(17, 8, VOID);
  // The neck: an S of gilt from the pillar up to a scroll curling over at the top.
  h.taper(
    [
      [3.5, 11.5],
      [1.6, 8.5],
      [3.6, 5.5],
      [2.2, 2.5],
      [4.5, 0.8],
    ],
    2.4,
    2,
    (x, y) => GOLD[x + y < 6 ? 5 : x < 3 ? 4 : 3]!,
  );
  h.set(6, 0, GOLD[4]!).set(6, 1, GOLD[3]!);
  // Strings from the neck across to the soundbox; the middle one has snapped and curls.
  const box = (y: number) => Math.floor(6 + ((y - 1.8) * 16) / 9.2) - 1;
  for (const y of [4, 9]) for (let x = 4; x <= box(y); x++) h.set(x, y, LINEN[4]!);
  for (let x = 4; x <= 6; x++) h.set(x, 7, LINEN[4]!);
  h.set(7, 8, LINEN[4]!).set(13, 6, LINEN[4]!).set(14, 7, LINEN[4]!);
  h.outline(INK);
  return h;
}

// ---- the snow day ----------------------------------------------------------------------------
//
// When it snows while the characters are out (morning to golden hour), she comes down from her
// tower and builds a snowman under the oak, and the knight stands guard beside her, sword planted,
// turning to look one way and then the other.

const GOWN = ["#561e4c", "#8a2f6c", "#bd4f8c", "#e584b0", "#f6bcd6"];
const PHAIR = ["#9a5e1e", "#d49a34", "#f2cf62", "#fae49a"];
const PSKIN = ["#cf8a68", "#efb894", "#f8d6bc"];
const CLOAK = ["#24102e", "#3c1c4e", "#57306c", "#734a8a"];
const ERMINE = ["#8e8a9a", "#c8c2c4", "#ece6e0", "#ffffff"];
const MITTEN = ["#8c1c26", "#c42e30", "#ec5040"];
const SNOWS = ["#6f7f9c", "#97a6c0", "#c3cee0", "#e6edf7", "#ffffff"];

/** She's out and it's snowing: the snowman, the knight on guard, her window empty. */
const snowDay = (c: Ctx) => awake(c.part) && c.p.look.snow;

/**
 * The princess out in the snow, facing right toward her snowman: a plum cloak trimmed with
 * ermine over her pink gown, red mittens, her crown. "high" pats the snowman's head; "low" bends
 * to pack snow on its body. She still cries from the afternoon on, as she does at her window.
 */
function princessOut(reach: "high" | "low", part: DayPart): Pix {
  const g = new Pix(24, 46);
  const bob = reach === "low" ? 2 : 0;
  // Her cloak behind her, to the ground.
  g.poly(
    [
      [8, 13 + bob],
      [12, 13 + bob],
      [11, 24],
      [8.5, 34],
      [6, 44],
      [1, 45],
      [3, 36],
      [5, 24],
    ],
    shade(CLOAK, 1, 13, 12, 32, 0.45),
  );
  // The far arm, behind her, reaching to the snow too.
  const far: Pt[] =
    reach === "high"
      ? [
          [10.5, 16 + bob],
          [15, 21],
          [19, 25],
        ]
      : [
          [10.5, 16 + bob],
          [14.5, 24],
          [18, 32],
        ];
  g.taper(far, 2.6, 2.2, GOWN[1]!);
  const [fx, fy] = far[2]!;
  g.ellipse(fx + 0.5, fy + 0.5, 1.4, 1.4, MITTEN[0]!);
  // The gown: a full skirt with folds, lit from the upper left.
  g.poly(
    [
      [8.5, 23],
      [15.5, 23],
      [19, 33],
      [21, 44],
      [3, 44],
      [5.5, 33],
    ],
    (x, y) => {
      const t = (y - 23) / 21;
      const fold = [10, 13.5, 17].some((f) => x === Math.round(f + (f - 12) * t * 0.9));
      return fold ? GOWN[1]! : ramp(GOWN, 1.02 - t * 0.35 - (x - 3) / 30, x, y);
    },
  );
  g.rect(3, 44, 19, 2, (x, y) => ERMINE[y === 44 ? (x < 10 ? 3 : 2) : x % 5 === 2 ? 0 : 1]!);
  for (const x of [6, 11, 16]) g.set(x, 45, INK);
  // Her bodice, a gold sash at the waist, ermine at her collar.
  g.poly(
    [
      [9, 14 + bob],
      [15, 14 + bob],
      [15.5, 23],
      [8.5, 23],
    ],
    shade(GOWN, 8.5, 14, 7, 9, 0.5, 0.15),
  );
  g.rect(9, 22, 7, 1, rows(GOLD, 22, [3])).set(9, 22, GOLD[4]!);
  g.ellipse(12, 14 + bob, 4.2, 1.6, (x) => ERMINE[x < 11 ? 3 : 2]!).set(13, 14 + bob, ERMINE[0]!);
  // Her hair down her back, her face turned to the snowman, her crown.
  g.taper(
    [
      [9.5, 8 + bob],
      [8.5, 16 + bob],
      [8, 24],
    ],
    4.4,
    3,
    (x, y) => ramp(PHAIR, 0.9 - (y - 8) / 30 - (x - 6) / 14, x, y),
  );
  g.rect(12, 11 + bob, 2, 3, PSKIN[0]!);
  g.ellipse(11.5, 7 + bob, 4.2, 4.4, shade(PHAIR, 7, 2.5, 9, 9, 0.4, 0.15));
  g.ellipse(13.6, 8.6 + bob, 2.8, 3.3, (x, y) => PSKIN[x > 14 ? 2 : y > 10 + bob ? 0 : 1]!);
  g.rect(11, 4 + bob, 6, 2, (x) => PHAIR[x < 14 ? 2 : 3]!).set(16, 6 + bob, PHAIR[2]!);
  g.set(16, 9 + bob, PSKIN[1]!);
  g.set(15, 8 + bob, "#2a1830").set(15, 10 + bob, "#f0a0a8").set(15, 11 + bob, "#c04a62");
  // The story doesn't stop for the snow: her tear from the afternoon, running by golden hour.
  if (part !== "morning") g.set(15, 9 + bob, "#9fd0ff");
  if (part === "golden") g.set(16, 10 + bob, "#9fd0ff");
  g.rect(9.5, 2 + bob, 5, 1, GOLD[3]!).set(10, 1 + bob, GOLD[4]!).set(12, 1 + bob, GOLD[4]!).set(12, 0 + bob, GOLD[5]!).set(14, 1 + bob, GOLD[4]!);
  g.set(12, 2 + bob, BLOOD[3]!);
  // The near arm in its sleeve, and a red mitten on the snow.
  const near: Pt[] =
    reach === "high"
      ? [
          [14, 15 + bob],
          [17.5, 18],
          [20.5, 21.5],
        ]
      : [
          [14, 15 + bob],
          [17, 22],
          [20, 29.5],
        ];
  g.taper(near, 2.8, 2.4, (x, y) => ramp(GOWN, 0.95 - (y - 15) / 22, x, y));
  const [hx, hy] = near[2]!;
  g.ellipse(hx + 0.6, hy + 0.6, 1.6, 1.6, (x) => MITTEN[x <= hx ? 2 : 1]!);
  g.outline(INK);
  return g;
}

/** The snowman at each stage of building: the base, the body, the head, then dressed. */
function snowman(stage: 0 | 1 | 2 | 3): Pix {
  const m = new Pix(22, 30);
  const ball = (cx: number, cy: number, rx: number, ry: number) => m.ellipse(cx, cy, rx, ry, shade(SNOWS, cx - rx, cy - ry, rx * 2, ry * 2, 0.45, 0.05));
  if (stage === 3) {
    // Twig arms, one waving up.
    m.taper(
      [
        [6, 16],
        [2.5, 12.5],
        [1, 10],
      ],
      1.2,
      1,
      WOOD[2]!,
    ).set(2, 12, WOOD[3]!).set(0, 10, WOOD[2]!);
    m.taper(
      [
        [16, 16],
        [19.5, 14],
        [21, 11],
      ],
      1.2,
      1,
      WOOD[2]!,
    ).set(20, 14, WOOD[3]!).set(21, 10, WOOD[2]!);
  }
  ball(11, 24.5, 7.5, 5.5);
  if (stage >= 1) ball(11, 16, 5.5, 4.5);
  if (stage >= 2) ball(11, 8.5, 4, 3.8);
  m.outline("#3a4258");
  if (stage === 3) {
    // Coal eyes and buttons, a carrot nose, the knight's blue for a scarf, a sprig of holly.
    m.set(10, 7, INK).set(12, 7, INK);
    m.set(13, 9, "#e8822a").set(14, 9, "#e8822a").set(15, 9, "#c4561a");
    m.set(10, 10, "#3a4258").set(11, 10.6, "#3a4258").set(12, 10, "#3a4258");
    m.set(11, 15, INK).set(11, 17, INK).set(11, 22, INK);
    m.rect(7, 12, 9, 1, (x) => BLUE[x < 10 ? 4 : 3]!).rect(7, 13, 9, 1, BLUE[2]!);
    m.rect(13, 14, 2, 4, (_x, y) => BLUE[y % 2 ? 2 : 3]!).set(13, 18, BLUE[1]!).set(14, 18, BLUE[4]!);
    m.set(9, 4, "#2f7d48").set(10, 4, BLOOD[3]!).set(11, 4, BLOOD[3]!).set(10, 3, "#2f7d48");
  }
  return m;
}

const PRINCESS_SMALL = [
  [
    "..j.j.j...",
    "..jjjjj...",
    ".yyyyyy...",
    ".yyyKKKK..",
    "yyyKKKeK..",
    "yyyKKKKK..",
    "yyy.KKK...",
    "cyyFFFFF..",
    "ccyPPPPPPM",
    "ccyPPPPP..",
    "cccPPPPP..",
    "ccQPPPPPP.",
    "cQQPPPPPP.",
    "cQPPPPPPPP",
    "QQPPPPPPPP",
    "FFFFFFFFFF",
  ],
  [
    "..........",
    "..j.j.j...",
    "..jjjjj...",
    ".yyyyyy...",
    ".yyyKKKK..",
    "yyyKKKeK..",
    "yyyKKKKK..",
    "yyy.KKK...",
    "cyyFFFFF..",
    "ccyPPPPP..",
    "cccPPPPPP.",
    "ccQPPPPPPM",
    "cQQPPPPPP.",
    "cQPPPPPPPP",
    "QQPPPPPPPP",
    "FFFFFFFFFF",
  ],
];
const SNOWMAN_SMALL = [
  ["...h.....", "..www....", ".wewew...", ".wwwoo...", "..www....", ".bbbbb...", "wwwdwww..", ".wwdww...", "wwwwwww..", "wwwwwwww.", "wwwwwwww.", ".wwwwww.."],
  [".........", ".........", ".........", ".........", ".........", ".........", ".........", ".........", "..www....", ".wwwwww..", "wwwwwwww.", ".wwwwww.."],
  [".........", ".........", ".........", ".........", ".........", "..www....", ".wwwww...", ".wwwww...", "wwwwwww..", "wwwwwwww.", "wwwwwwww.", ".wwwwww.."],
];

/** The two of them small, for the corner (the Settings picker, the phone). */
function snowDaySmall(part: DayPart): { girl: Pix[]; man: Pix[] } {
  const key = { j: GOLD[4]!, y: PHAIR[2]!, K: PSKIN[1]!, e: "#2a1830", F: ERMINE[2]!, P: GOWN[3]!, Q: GOWN[2]!, c: CLOAK[2]!, M: MITTEN[2]! };
  const girl = PRINCESS_SMALL.map((g, i) => {
    const px = grid(g, key);
    if (part !== "morning") px.set(6, 5 + i, "#9fd0ff");
    return px.outline(INK);
  });
  const man = SNOWMAN_SMALL.map((g) => grid(g, { w: SNOWS[3]!, e: INK, o: "#e8822a", b: BLUE[3]!, d: "#3a4258", h: BLOOD[3]! }).outline("#3a4258"));
  return { girl, man };
}

/** Snow settled on the knight: the top of his helm, his shoulders, his arms. */
function snowOn(px: Pix, belowY: number) {
  for (let x = 0; x < px.w; x++)
    for (let y = 0; y < belowY; y++) {
      const col = px.get(x, y);
      if (!col) continue;
      if (col !== INK) px.set(x, y, SNOWS[4]!);
      else if (px.get(x, y + 1) && px.get(x, y + 1) !== INK) px.set(x, y + 1, SNOWS[3]!);
      break;
    }
  return px;
}

/** A picture and its mirror image, taking turns: somebody looking one way, then the other. */
function lookAround(c: Ctx, body: Pix, blood: Pix, ox: number, oy: number, period: number): string {
  const flip = (px: Pix) => new Pix(px.w, px.h).stamp(px, 0, 0, true);
  const sides = [
    { body, blood },
    { body: flip(body), blood: flip(blood) },
  ];
  if (!c.animated) return out(c, body, ox, oy) + glow(c, blood, ox, oy);
  return sides.map((v, i) => `<g${c.p.move("px-f2", undefined, (i * period) / 2, period)}>${out(c, v.body, ox, oy)}${glow(c, v.blood, ox, oy)}</g>`).join("");
}

/** Footprints from her door out across the grass, two by two: in the snow, or muddy in a storm. */
function footprints(px: Pix, from: number, to: number, top: (x: number) => number, pal: readonly [string, string] = ["#9aa8c0", "#aeb9cd"]) {
  for (let x = from, i = 0; x < to; x += 5, i++) {
    const y = Math.round(top(x));
    px.set(x, y + (i % 2), pal[0]).set(x + 1, y + (i % 2), pal[1]);
  }
}

// ---- the storm dance -------------------------------------------------------------------------
// In a heavy storm while the characters are out, she comes down from her tower and the two of
// them dance in the mud under the oak: hands held, a twirl under his raised arm, a hop that
// sends the mud flying. The dragon dances beside them. As with the snow day, nothing else about
// the hour changes: his wounds, the helm and the cape, the dragon's size, her tears.

const MUD = ["#24160e", "#3a2414", "#563620", "#74502e", "#94703e"];
/** Dance hall rhythm: one round of four beats. */
const BEAT_ROUND = 2.4;

/** A heavy storm while they're out: the dance in the mud, her window empty. */
const stormDance = (c: Ctx) => awake(c.part) && c.p.look.storm && !c.p.look.snow;

/** Mud splashed up a figure from `fromY` down, thicker toward the ground (not on the outline). */
function mudOn(px: Pix, fromY: number): Pix {
  for (let y = fromY; y < px.h; y++) {
    const k = ((y - fromY + 1) / (px.h - fromY + 1)) * 0.7;
    for (let x = 0; x < px.w; x++) {
      const col = px.get(x, y);
      if (!col || col === INK) continue;
      if ((hash(x * 7 + 3, y * 13 + 1) % 100) / 100 < k) px.set(x, y, MUD[1 + (hash(x, y * 3) % 3)]!);
    }
  }
  return px;
}

/** The meadow churned to mud between x0 and x1: ragged ends, ruts full of rain, footprints. */
function mudGround(px: Pix, top: (x: number) => number, x0: number, x1: number) {
  for (let x = x0; x < x1; x++) {
    const edge = Math.min(x - x0, x1 - 1 - x);
    const t = Math.round(top(x));
    const depth = edge < 3 ? edge + 1 : 4 + (hash(x, 41) % 2);
    for (let d = 0; d < depth; d++) {
      if (edge < 4 && hash(x, d + 50) % 3 === 0) continue;
      const lit = d === 0 ? 3 : d === 1 ? 2 : 1;
      px.set(x, t + d, MUD[clampI(lit + (hash(x, t + d) % 7 === 0 ? 1 : 0) - (hash(x * 3, d) % 9 === 0 ? 1 : 0), 0, MUD.length - 1)]!);
    }
  }
  // Rain standing in the ruts, the sky caught along their near edge.
  for (let x = x0 + 5 + (hash(x0, 3) % 6); x < x1 - 8; x += 13 + (hash(x, 17) % 9)) {
    const w = 4 + (hash(x, 19) % 5);
    const t = Math.round(top(x + w / 2));
    for (let i = 0; i < w; i++) {
      const e = i === 0 || i === w - 1;
      px.set(x + i, t, e ? MUD[0]! : i < w / 3 ? "#8ea4c0" : "#4e6284");
      if (!e) px.set(x + i, t + 1, i === 1 || i === w - 2 ? MUD[0]! : "#3a4a64");
    }
  }
  // Footprints pressed into it.
  for (let x = x0 + 3; x < x1 - 3; x += 7) {
    const t = Math.round(top(x));
    if (hash(x, 23) % 3) px.set(x, t + 1, MUD[0]!).set(x + 1, t + 1, MUD[0]!);
  }
}

/**
 * The princess dancing, facing right (it's mirrored to face him): "hands" holds both hands out
 * to him; "twirl" spins under his raised hand, her skirt flaring and her hair swinging out. No
 * cloak in the rain, mud up her hem, and her tears as the hour has them. 26 x 50 (the top four
 * rows are for the raised hand).
 */
function princessDance(pose: "hands" | "twirl", part: DayPart): Pix {
  const g = new Pix(26, 50);
  const twirl = pose === "twirl";
  // The far arm: out behind her for balance in the twirl, else held out to him.
  const far: Pt[] = twirl
    ? [
        [10.5, 20],
        [6, 23],
        [2.5, 25],
      ]
    : [
        [10.5, 20],
        [15, 21],
        [19.5, 21.5],
      ];
  g.taper(far, 2.4, 2, GOWN[1]!);
  g.ellipse(far[2]![0], far[2]![1], 1.2, 1.2, PSKIN[0]!);
  // Her hair down her back, swinging out as she spins.
  g.taper(
    twirl
      ? [
          [9.5, 12],
          [5, 17],
          [1.5, 22],
        ]
      : [
          [9.5, 12],
          [8.5, 20],
          [8, 28],
        ],
    4.4,
    twirl ? 2 : 3,
    (x, y) => ramp(PHAIR, 0.9 - (y - 12) / 30 - (x - 4) / 16, x, y),
  );
  // The skirt, full, flaring out in the twirl (her stockings and slippers show under it).
  if (twirl) {
    g.rect(10, 45, 2, 3, LINEN[2]!).rect(14, 45, 2, 3, LINEN[3]!);
    g.rect(9, 48, 4, 2, GOWN[0]!).rect(14, 48, 4, 2, GOWN[0]!);
  } else g.rect(7, 49, 4, 1, GOWN[0]!).rect(13, 49, 4, 1, GOWN[0]!);
  const skirt: Pt[] = twirl
    ? [
        [8.5, 27],
        [15.5, 27],
        [21, 35],
        [25, 43],
        [23, 45],
        [2, 45],
        [0, 43],
        [4, 35],
      ]
    : [
        [8.5, 27],
        [15.5, 27],
        [19, 37],
        [21, 48],
        [3, 48],
        [5.5, 37],
      ];
  const hem = twirl ? 44 : 47;
  g.poly(skirt, (x, y) => {
    const t = (y - 27) / (hem - 27);
    const spread = twirl ? 1.6 : 0.9;
    const fold = [10, 13.5, 17].some((f) => x === Math.round(f + (f - 12) * t * spread));
    if (y >= hem) return y === hem ? GOLD[3]! : GOWN[0]!;
    return fold ? GOWN[1]! : ramp(GOWN, 1.02 - t * 0.35 - (x - 3) / 30, x, y);
  });
  // Her bodice, a gold sash at the waist, a lace collar.
  g.poly(
    [
      [9, 18],
      [15, 18],
      [15.5, 27],
      [8.5, 27],
    ],
    shade(GOWN, 8.5, 18, 7, 9, 0.5, 0.15),
  );
  g.rect(9, 26, 7, 1, rows(GOLD, 26, [3])).set(9, 26, GOLD[4]!);
  g.rect(10, 18, 5, 1, LINEN[4]!).set(14, 18, LINEN[3]!);
  // Her face turned to him (up to his hand in the twirl), her crown.
  g.rect(12, 15, 2, 3, PSKIN[0]!);
  g.ellipse(11.5, 11, 4.2, 4.4, shade(PHAIR, 7, 6.5, 9, 9, 0.4, 0.15));
  g.ellipse(13.6, 12.6, 2.8, 3.3, (x, y) => PSKIN[x > 14 ? 2 : y > 14 ? 0 : 1]!);
  g.rect(11, 8, 6, 2, (x) => PHAIR[x < 14 ? 2 : 3]!).set(16, 10, PHAIR[2]!);
  g.set(16, 13, PSKIN[1]!);
  g.set(15, 12, "#2a1830").set(15, 14, "#f0a0a8").set(15, 15, "#c04a62");
  // The story doesn't stop for the rain: her tear from the afternoon, running by golden hour.
  if (part !== "morning") g.set(15, 13, "#9fd0ff");
  if (part === "golden") g.set(16, 14, "#9fd0ff");
  g.rect(9.5, 6, 5, 1, GOLD[3]!).set(10, 5, GOLD[4]!).set(12, 5, GOLD[4]!).set(12, 4, GOLD[5]!).set(14, 5, GOLD[4]!);
  g.set(12, 6, BLOOD[3]!);
  // The near arm: raised high to his hand in the twirl, else held out to him.
  const near: Pt[] = twirl
    ? [
        [14, 19],
        [16, 10],
        [17.5, 1.5],
      ]
    : [
        [14, 19],
        [17.5, 20],
        [21, 20.5],
      ];
  g.taper(near, 2.8, 2.4, (x, y) => ramp(GOWN, 0.95 - (y - 4) / 30, x, y));
  g.ellipse(near[2]![0] + 0.4, near[2]![1] + 0.2, 1.3, 1.3, (x) => PSKIN[x <= near[2]![0] ? 2 : 1]!);
  g.outline(INK);
  return mudOn(g, twirl ? 38 : 41);
}

/** A picture and its mirror image (somebody turned the other way). */
const mirrored = (px: Pix) => new Pix(px.w, px.h).stamp(px, 0, 0, true);

interface Beat {
  body: Pix;
  /** Kept red at every hour (his wounds). */
  blood?: Pix;
  x: number;
  y: number;
}

/** Somebody dancing: one picture per beat, where they are on that beat, in time with the others. */
function dance(c: Ctx, beats: Beat[], period = BEAT_ROUND): string {
  const write = (b: Beat) => out(c, b.body, b.x, b.y) + (b.blood ? glow(c, b.blood, b.x, b.y) : "");
  if (!c.animated) return write(beats[0]!);
  const cls = beats.length === 4 ? "px-f4" : beats.length === 3 ? "px-f3" : "px-f2";
  return beats.map((b, i) => `<g${c.p.move(cls, undefined, turnAt(i, beats.length, period), period)}>${write(b)}</g>`).join("");
}

/**
 * The dragon dancing at its size for the hour: the little ones hop and turn about; the grown
 * one, lying behind them, bobs its great head to the beat. Returns the drawing and its middle.
 */
function dragonDance(c: Ctx, x: number, gy: number): { svg: string; at: Pt } {
  const make = () => (c.part === "morning" ? dragonBaby() : c.part === "afternoon" ? dragonYoung() : dragonGrown());
  const { w, h } = make();
  const y = gy - h + 1;
  const beats: Beat[] =
    c.part === "golden"
      ? [
          { body: make(), x, y },
          { body: make(), x, y: y - 1 },
          { body: make(), x, y },
          { body: make(), x, y: y - 1 },
        ]
      : [
          { body: make(), x, y },
          { body: make(), x, y: y - 2 },
          { body: mirrored(make()), x, y },
          { body: mirrored(make()), x, y: y - 2 },
        ];
  // Its pivot where the sitting dragon of that size has it, so a poke turns it about the same spot.
  const at: Pt = c.part === "golden" ? [(x + 60) * c.u, (y + 38) * c.u] : [(x + w / 2) * c.u, (gy - h / 2) * c.u];
  return { svg: dance(c, beats), at };
}

/** Mud kicked up as they land, on the third beat. */
function splashes(c: Ctx, feet: readonly Pt[]): string {
  if (!c.animated) return "";
  return feet
    .map(([x, y], i) => {
      const drop = new Pix(2, 2).set(0, 0, MUD[3]!).set(1, 0, MUD[2]!).set(0, 1, MUD[2]!);
      const dx = (i % 2 ? 3 : -3) * c.u;
      return `<g${c.p.move("px-splash", undefined, BEAT_ROUND / 2, BEAT_ROUND, `--dx:${dx}px;--dy:${-5 * c.u}px;--n:5`)}>${out(c, drop, x, y)}</g>`;
    })
    .join("");
}

/** The little dragon for the corner, facing left: horns, a wing up, a curled tail, two feet. */
const DRAGON_SMALL = [
  "..h.h......",
  ".rrrr......",
  "rrerr..w...",
  ".rrr..ww...",
  "...rrwww...",
  "...rrrww..t",
  "...rbbrrr.t",
  "...rbbrrrt.",
  "....f..f...",
];

/** The two of them small, for the corner: she spins, the little dragon hops beside her. */
function stormDanceSmall(c: Ctx, gx: number, dx: number, base: number): string {
  const key = { j: GOLD[4]!, y: PHAIR[2]!, K: PSKIN[1]!, e: "#2a1830", F: GOLD[3]!, P: GOWN[3]!, Q: GOWN[2]!, c: GOWN[2]!, M: PSKIN[1]! };
  const girl = (i: number) => {
    const px = grid(PRINCESS_SMALL[0]!, key);
    if (c.part !== "morning") px.set(6, 5, "#9fd0ff");
    mudOn(px.outline(INK), 13);
    return i % 2 ? mirrored(px) : px;
  };
  const drake = () => grid(DRAGON_SMALL, { h: BONE[3]!, r: SCALE[3]!, e: "#f2c84a", w: WING[2]!, b: BELLY[2]!, t: SCALE[2]!, f: SCALE[1]! }).outline(DRAGON_INK);
  const gy = base - 16;
  const dy = base - 9;
  const her = dance(c, [0, 1, 0, 1].map((i, k) => ({ body: girl(i), x: gx + (k === 2 ? 1 : 0), y: gy - (k === 2 ? 1 : 0) })));
  const it = dance(c, [0, 1, 0, 1].map((hop, k) => ({ body: k > 1 ? mirrored(drake()) : drake(), x: dx, y: dy - hop })));
  return `<g${c.p.actor("princess", [(gx + 5) * c.u, (gy + 8) * c.u])}>${her}</g><g${c.p.actor("dragon", [(dx + 5) * c.u, (dy + 4) * c.u])}>${it}</g>`;
}

// ---- the dragon ------------------------------------------------------------------------------

/** The baby dragon sitting up, facing left to look at the knight. */
function dragonBaby(): Pix {
  const d = new Pix(18, 15);
  // Tail curling round from behind, tipped with a spade.
  d.taper(
    [
      [11, 13],
      [14.5, 12.8],
      [16, 10],
      [15, 8],
    ],
    3,
    1.4,
    SCALE[2]!,
  );
  d.set(15, 7, SCALE[3]!).set(14, 7, SCALE[2]!).set(16, 7, SCALE[2]!);
  // A small wing folded on its back.
  d.poly(
    [
      [10, 5],
      [14, 1.5],
      [15.5, 6],
      [12.5, 9],
    ],
    (_x, y) => WING[y < 5 ? 3 : 2]!,
  );
  // Body sitting up, with a pale belly.
  d.ellipse(9.5, 10, 4.6, 4.3, shade(SCALE, 5, 5.7, 9.2, 8.6, 0.3, 0.06));
  d.ellipse(7.6, 10.8, 2.4, 3.3, (_x, y) => BELLY[y % 2 ? 2 : 3]!);
  // A big head looking up, a short snout.
  d.ellipse(6.4, 5, 4.3, 3.7, shade(SCALE, 2, 1.3, 8.6, 7.4, 0.3, 0.05));
  d.ellipse(2.8, 6.3, 2.5, 1.8, shade(SCALE, 0.3, 4.5, 5, 3.6, 0.3, 0.08));
  // Feet.
  d.rect(5, 13, 3, 2, SCALE[1]!).rect(10, 13, 3, 2, SCALE[1]!);
  d.outline(DRAGON_INK);
  // Horn nubs, a big bright eye, a nostril.
  d.set(7, 0, BONE[4]!).set(9, 1, BONE[3]!);
  d.set(5, 4, VOID).set(5, 5, VOID).set(6, 4, VOID).set(6, 5, "#3a1418").set(5, 4, "#ffffff");
  d.set(1, 5, SCALE[1]!);
  return d;
}

/** The dragon grown by the afternoon: sitting tall, wings half open, still by the knight. */
function dragonYoung(): Pix {
  const d = new Pix(32, 26);
  // Tail coiled at its side.
  d.taper(
    [
      [20, 22],
      [26, 23.5],
      [30, 20],
      [28.5, 16.5],
    ],
    4.4,
    1.6,
    shade(SCALE, 19, 16, 12, 9, 0.2),
  );
  d.poly(
    [
      [28, 17],
      [30.5, 14],
      [31, 17.5],
    ],
    SCALE[3]!,
  );
  // Wings half open behind it, with dark finger bones.
  d.poly(
    [
      [17, 10],
      [24, 1],
      [30, 4],
      [28.5, 9],
      [26, 13],
      [21, 15],
    ],
    (x, y) => WING[x + y * 0.6 < 26 ? 3 : 2]!,
  );
  d.line(18, 10, 24, 1.5, 1.2, SCALE[1]!);
  d.line(24, 2, 28.5, 9, 1, WING[1]!);
  d.line(24, 2, 26, 12.5, 1, WING[1]!);
  // Haunch, chest and belly plates.
  d.ellipse(19.5, 18.5, 5, 5, shade(SCALE, 14.5, 13.5, 10, 10, 0.3, 0.02));
  d.ellipse(14.5, 16, 5.4, 6.6, shade(SCALE, 9, 9.5, 11, 13.2, 0.3, 0.06));
  d.ellipse(12.4, 17.2, 2.8, 5.2, (_x, y) => BELLY[y % 2 ? 2 : 3]!);
  // A long neck up to the head, which looks down at the knight.
  d.taper(
    [
      [14, 12],
      [11, 7],
      [9, 5],
    ],
    6,
    4.2,
    shade(SCALE, 7, 3, 9, 10, 0.3, 0.06),
  );
  d.ellipse(7.2, 4.6, 4.2, 3.4, shade(SCALE, 3, 1.2, 8.4, 6.8, 0.3, 0.08));
  d.ellipse(3, 6, 3.4, 2, shade(SCALE, 0, 4, 6.8, 4, 0.3, 0.1));
  // Legs and claws.
  d.rect(11, 22, 4, 3, SCALE[2]!).rect(19, 23, 5, 2, SCALE[1]!);
  d.outline(DRAGON_INK);
  // Horns sweeping back, spines down the neck, an eye, a nostril, a little smoke-dark mouth.
  d.taper(
    [
      [9, 2],
      [12, 0.6],
      [14.5, 0.4],
    ],
    1.6,
    1,
    BONE[3]!,
  );
  d.set(12, 6, BONE[3]!).set(13, 8, BONE[3]!).set(15, 10, BONE[3]!);
  d.set(6, 3, VOID).set(6, 4, VOID).set(7, 3, "#ffe7a0");
  d.set(1, 5, SCALE[1]!);
  d.rect(1, 7, 4, 1, SCALE[1]!);
  return d;
}

/** A dragon asleep curled up (for the top of a dialog), `big` once it has grown. */
function dragonAsleep(big: boolean): Pix {
  const w = big ? 34 : 24;
  const h = big ? 16 : 12;
  const d = new Pix(w, h);
  const k = big ? 1 : 0.72;
  // Tail around the front.
  d.taper(
    [
      [w * 0.86, h - 3],
      [w * 0.5, h - 1.5],
      [w * 0.14, h - 2.5],
      [w * 0.05, h - 5],
    ],
    3.2 * k + 0.6,
    1.2,
    SCALE[2]!,
  );
  // The curled body and a folded wing on top.
  d.ellipse(w * 0.55, h - 6 * k - 1.5, w * 0.36, 5.5 * k + 0.8, shade(SCALE, w * 0.2, h - 12 * k - 2, w * 0.72, 11 * k + 1.6, 0.3, 0.05));
  d.poly(
    [
      [w * 0.4, h - 9 * k - 2],
      [w * 0.62, h - 13 * k - 2],
      [w * 0.86, h - 10 * k - 2],
      [w * 0.74, h - 6 * k - 2],
    ],
    (_x, y) => WING[y < h - 10 * k - 2 ? 3 : 2]!,
  );
  // The head resting on its paws at the left.
  d.ellipse(w * 0.24, h - 4.2 * k - 1, 4.6 * k + 0.6, 3.4 * k + 0.5, shade(SCALE, w * 0.24 - 5 * k, h - 8 * k - 1.5, 10 * k, 7 * k, 0.3, 0.08));
  d.ellipse(w * 0.11, h - 3.4 * k - 1, 2.6 * k + 0.4, 1.9 * k + 0.4, SCALE[3]!);
  d.outline(DRAGON_INK);
  // Closed eye, horns.
  const ex = Math.round(w * 0.22);
  const ey = Math.round(h - 5 * k - 1.5);
  d.set(ex, ey, DRAGON_INK).set(ex + 1, ey, DRAGON_INK);
  d.set(ex + 3, ey - 3, BONE[3]!).set(ex + 4, ey - 4, BONE[4]!);
  return d;
}

/** What's left of the dragon in the small hours: a skeleton lying along the ground, skull to the left. */
function skeleton(): Pix {
  const s = new Pix(96, 30);
  const bone = (x: number, y: number) => ramp(BONE, 0.92 - y / 40 - (hash(x, y) % 5) * 0.03, x, y);
  // Skull: a long horned head lying on its side, the jaw fallen open.
  s.ellipse(15, 20, 6.5, 5, bone);
  s.poly(
    [
      [3, 22],
      [10, 17],
      [12, 23],
      [4, 24.5],
    ],
    bone,
  );
  s.poly(
    [
      [4, 26.5],
      [12, 24.5],
      [14, 26],
      [6, 28],
    ],
    bone,
  );
  s.taper(
    [
      [18, 16],
      [22, 11],
      [27, 9],
    ],
    2.6,
    1,
    bone,
  );
  s.taper(
    [
      [16, 16],
      [18, 12],
      [21, 10],
    ],
    2,
    1,
    BONE[2]!,
  );
  // The spine: neck bones arching up, the back, and the tail along the ground to the right.
  const spine: Pt[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = 21 + t * 72;
    const y = t < 0.18 ? 19 - Math.sin((t / 0.18) * (Math.PI / 2)) * 7 : t < 0.55 ? 12 + (t - 0.18) * 6 : 14.2 + Math.pow((t - 0.55) / 0.45, 1.4) * 11;
    spine.push([x, y]);
  }
  spine.forEach(([x, y], i) => {
    const size = i < 30 ? 1.3 : 1.3 - (i - 30) * 0.08;
    if (i % 2 === 0) s.ellipse(x, y, size + 0.2, size, bone);
  });
  // Ribs curving down from the back to the ground.
  for (let i = 0; i < 8; i++) {
    const x = 37 + i * 3.4;
    const y = 12.5 + i * 0.2;
    s.taper(
      [
        [x, y],
        [x - 2.2, y + 6],
        [x - 1.2, y + 11.5],
      ],
      1.2,
      1,
      bone,
    );
  }
  // The near wing: arm bones raised, finger bones fanning out, a few rags of skin.
  s.taper(
    [
      [39, 12],
      [45, 4],
    ],
    2.2,
    1.6,
    bone,
  );
  s.taper(
    [
      [45, 4],
      [56, 1.8],
    ],
    1.6,
    1.2,
    bone,
  );
  for (const [ex, ey] of [
    [70, 3],
    [69, 9],
    [64, 13],
  ] as const)
    s.line(56, 2, ex, ey, 1, BONE[2]!);
  s.poly(
    [
      [56, 2.5],
      [63, 4],
      [60, 8],
    ],
    (x, y) => (threshold(x, y) > 0.5 ? WING[1]! : null),
  );
  // Legs folded under, claws on the ground.
  s.taper(
    [
      [42, 18],
      [38, 24],
      [35, 27],
    ],
    1.8,
    1.2,
    bone,
  );
  s.taper(
    [
      [64, 15],
      [68, 22],
      [64, 27],
    ],
    2.2,
    1.4,
    bone,
  );
  s.ellipse(64, 15, 3, 2, bone);
  for (const [x, y] of [
    [33, 28],
    [35, 28],
    [62, 28],
    [64, 28],
  ] as const)
    s.set(x, y, BONE[3]!);
  // The tail ends in a spade of bone.
  s.poly(
    [
      [91, 25.5],
      [95.5, 23],
      [95, 27.5],
    ],
    bone,
  );
  s.outline(BONE[0]!);
  // Dark eye socket, nostril and teeth.
  s.rect(15, 18, 2, 2, VOID).set(5, 22, VOID);
  for (let x = 5; x < 12; x += 2) s.set(x, 25, BONE[4]!);
  return s;
}

/** A crow, facing left. */
const crow = () => grid(CROW_SPRITE, { o: CROW[0]!, "1": CROW[1]!, "2": CROW[3]!, w: "#c8ced6", b: "#4a4440", l: "#3a3430" });

/**
 * The dragon full grown by golden hour, as long as its bones will be: lying behind the knight,
 * wings folded, its neck raised and its head turned to her tower.
 */
function dragonGrown(): Pix {
  const d = new Pix(104, 54);
  // The far wing, folded, behind the body.
  d.poly(
    [
      [52, 24],
      [66, 6],
      [86, 10],
      [94, 22],
      [80, 30],
    ],
    (x, y) => WING[x + y < 90 ? 2 : 1]!,
  );
  // The tail sweeping right and curling up, ending in a spade.
  d.taper(
    [
      [80, 46],
      [92, 49],
      [100, 46],
      [102, 38],
      [98, 33],
    ],
    9,
    2.4,
    shade(SCALE, 78, 32, 26, 20, 0.2, -0.04),
  );
  d.poly(
    [
      [95, 32],
      [99, 25],
      [103, 32],
    ],
    SCALE[3]!,
  );
  // The far legs, in shadow.
  d.rect(36, 44, 6, 9, SCALE[1]!).rect(70, 46, 6, 7, SCALE[1]!);
  // A long body lying along the ground, the haunch behind, belly plates underneath.
  d.ellipse(62, 40, 27, 12.5, shade(SCALE, 35, 27.5, 54, 25, 0.25, 0.04));
  d.ellipse(82, 40, 11, 10.5, shade(SCALE, 71, 29.5, 22, 21, 0.3, 0.02));
  for (let x = 38; x <= 86; x++) {
    const t = (x - 62) / 27;
    if (Math.abs(t) >= 1) continue;
    const bottom = Math.floor(40 + 12.5 * Math.sqrt(1 - t * t)) - 1;
    for (let y = bottom - 4; y <= bottom; y++) d.set(x, y, x % 4 === 0 ? BELLY[0]! : BELLY[y >= bottom - 1 ? 1 : 2]!);
  }
  // The near legs: a foreleg planted in front, the hind leg folded under the haunch.
  d.taper(
    [
      [45, 40],
      [42, 47],
      [40, 51],
    ],
    7.5,
    5,
    shade(SCALE, 36, 37, 11, 15, 0.3, 0.06),
  );
  d.rect(33, 50, 11, 3, rows(SCALE, 50, [3, 2, 1]));
  d.taper(
    [
      [84, 42],
      [80, 48],
      [84, 51],
    ],
    8,
    5,
    shade(SCALE, 77, 38, 11, 14, 0.3, 0.02),
  );
  d.rect(78, 50, 12, 3, rows(SCALE, 50, [3, 2, 1]));
  // The near wing folded on its back, with dark finger bones.
  d.poly(
    [
      [46, 31],
      [60, 9],
      [78, 12],
      [88, 26],
      [72, 33],
      [58, 35],
    ],
    (_x, y) => WING[y < 18 ? 3 : y < 27 ? 2 : 1]!,
  );
  d.line(47, 30, 60, 10, 1.4, SCALE[1]!);
  d.line(60, 10, 78, 13, 1.2, SCALE[1]!);
  d.line(60, 11, 86, 25, 1, WING[0]!);
  d.line(60, 11, 72, 32, 1, WING[0]!);
  // The neck rising from the shoulders, plated down the throat.
  d.taper(
    [
      [47, 37],
      [38, 27],
      [30, 19],
      [23, 14],
    ],
    15,
    9,
    shade(SCALE, 16, 8, 34, 30, 0.35, 0.06),
  );
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const cx = 47 - t * 24;
    const cy = 37 - t * 23;
    const off = 7.5 - t * 3 - 1.6;
    const x = Math.round(cx - 0.69 * off);
    const y = Math.round(cy + 0.72 * off);
    d.set(x, y, BELLY[i % 2 ? 2 : 3]!).set(x + 1, y, BELLY[2]!).set(x, y - 1, BELLY[2]!);
  }
  // The head, a long snout and a heavy jaw.
  d.ellipse(17, 11, 9, 6.5, shade(SCALE, 8, 4.5, 18, 13, 0.3, 0.08));
  d.ellipse(6.5, 13.5, 6.5, 3.8, shade(SCALE, 0, 9.7, 13, 7.6, 0.3, 0.1));
  d.rect(2, 16, 13, 2, rows(SCALE, 16, [2, 1]));
  // Spines down the neck and along the tail.
  for (const [x, y] of [
    [27, 10],
    [32, 14],
    [37, 19],
    [42, 24],
    [90, 42],
    [96, 41],
  ] as const)
    d.poly(
      [
        [x - 1.5, y + 1.5],
        [x + 0.5, y - 2],
        [x + 1.5, y + 1.5],
      ],
      BONE[2]!,
    );
  d.outline(DRAGON_INK);
  // Horns sweeping back.
  d.taper(
    [
      [19, 5.5],
      [26, 2],
      [33, 1.5],
    ],
    3,
    1,
    (x) => BONE[x > 28 ? 4 : 3]!,
  );
  d.taper(
    [
      [14.5, 5],
      [19, 1.5],
      [24, 0.6],
    ],
    2.4,
    1,
    BONE[3]!,
  );
  // A burning eye, the nostril, a mouth line and teeth, claws.
  d.set(13, 9, "#ffe070").set(14, 9, VOID).set(12, 8, SCALE[1]!).set(13, 8, SCALE[1]!).set(14, 8, SCALE[1]!);
  d.set(2, 12, VOID);
  for (let x = 3; x <= 11; x++) d.set(x, 15, DRAGON_INK);
  d.set(5, 16, BONE[4]!).set(8, 16, BONE[4]!).set(11, 16, BONE[3]!);
  for (const x of [32, 34, 36, 77, 79, 81]) d.set(x, 52, BONE[4]!);
  return d;
}

// ---- small things ----------------------------------------------------------------------------

type ShieldState = "fine" | "dented" | "cracked";

/** His shield, leaning on the oak: a heater of blue with the gold tower, rimmed in steel. */
function shield(state: ShieldState): Pix {
  const s = new Pix(12, 16);
  const outline: Pt[] = [
    [0.5, 0.5],
    [11.5, 0.5],
    [11.5, 7],
    [10, 11.5],
    [6, 15.5],
    [2, 11.5],
    [0.5, 7],
  ];
  s.poly(outline, cols(STEEL, 0, [5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2]));
  s.poly(
    [
      [1.5, 1.5],
      [10.5, 1.5],
      [10.5, 7],
      [9.2, 10.8],
      [6, 14],
      [2.8, 10.8],
      [1.5, 7],
    ],
    shade(BLUE, 1.5, 1.5, 9, 12.5, 0.45, 0.05),
  );
  // The gold tower.
  s.rect(5, 4, 3, 7, GOLD[3]!).set(4, 3, GOLD[4]!).set(6, 3, GOLD[4]!).set(8, 3, GOLD[3]!).set(5, 4, GOLD[4]!);
  s.set(6, 8, BLUE[0]!).set(6, 9, BLUE[0]!);
  if (state !== "fine") {
    // A dent and a long scratch.
    s.set(3, 9, BLUE[0]!).set(4, 9, BLUE[4]!).set(3, 10, BLUE[4]!);
    for (let i = 0; i < 6; i++) s.set(2 + i, 2 + Math.round(i * 0.5), STEEL[5]!);
  }
  if (state === "cracked") {
    let x = 7;
    for (let y = 1; y < 12; y++) {
      x += y % 3 === 0 ? 1 : y % 4 === 0 ? -1 : 0;
      s.set(x, y, VOID);
    }
  }
  s.outline(INK);
  return s;
}

/** An arrow stuck in the ground (or in the shield), leaning `lean` (-1 or 1), fletched. */
function arrow(px: Pix, x: number, y: number, len: number, lean: number) {
  for (let i = 0; i < len; i++) px.set(x + Math.round((i / len) * 2 * lean), y - i, WOOD[3]!);
  const tx = x + 2 * lean;
  const ty = y - len;
  px.set(tx, ty, LINEN[4]!).set(tx - lean, ty, "#b8323a").set(tx, ty + 1, LINEN[3]!).set(tx - lean, ty + 1, "#b8323a");
}

const MUSHROOM = [".rrr.", "rwrrr", "rrrwr", "..s..", "..s.."];
const mushroom = () => grid(MUSHROOM, { r: SHROOM[2]!, w: SHROOM[3]!, s: "#e8dcc8" });

const BUTTERFLY = [
  ["ww.ww", "wwoww", ".w.w."],
  ["..w..", ".wow.", "..w.."],
];
const BAT = [
  ["#.....#", "##.o.##", ".##o##."],
  [".......", "..#o#..", "##.o.##"],
];
const RABBIT = [
  ["....22.", "....12.", "..1122.", "w11112e", ".11111.", "..1.1.."],
  [".......", "...221.", "..1122.", "w11112e", ".11111.", "..1.1.."],
];

/** A lantern, lit or not (5 x 9, hung from its ring at the top). */
function lantern(lit: boolean): Pix {
  const l = new Pix(5, 9);
  l.rect(2, 0, 1, 2, STEEL[2]!).rect(1, 2, 3, 1, STEEL[3]!).rect(0, 3, 5, 1, STEEL[2]!);
  l.rect(0, 4, 5, 4, STEEL[1]!).rect(1, 4, 3, 4, lit ? FIRE[3]! : "#2a2a36");
  if (lit) l.set(2, 5, FIRE[5]!).set(2, 6, FIRE[4]!);
  l.rect(0, 8, 5, 1, STEEL[2]!);
  return l;
}

/** The knight's horse, a bay with his blue blanket: head up, or down grazing; the tail swishing. */
function horse(grazing: boolean, swish: boolean): Pix {
  const h = new Pix(36, 22);
  const H = HORSE;
  h.taper(
    swish
      ? [
          [5, 6],
          [2, 10],
          [2.5, 16],
        ]
      : [
          [5, 6],
          [3, 11],
          [4, 17],
        ],
    2.8,
    1.4,
    MANE[1]!,
  );
  // The far legs, in shadow.
  h.rect(10, 13, 2, 7, H[1]!).rect(25, 13, 2, 7, H[1]!).rect(10, 20, 2, 1, MANE[0]!).rect(25, 20, 2, 1, MANE[0]!);
  // Barrel, rump and chest.
  h.ellipse(17, 9.5, 11, 4.8, shade(H, 6, 4.7, 22, 9.6, 0.2, 0.12));
  h.ellipse(8.5, 9, 4.5, 4.6, shade(H, 4, 4.4, 9, 9.2, 0.3, 0.14));
  h.ellipse(25.5, 9.5, 4.2, 4.6, shade(H, 21.3, 4.9, 8.4, 9.2, 0.3, 0.12));
  // Neck and head: up and looking about, or down in the grass.
  if (grazing) {
    h.taper(
      [
        [26, 7],
        [30, 12],
        [31.5, 16.5],
      ],
      6,
      4,
      shade(H, 26, 6, 8, 12, 0.3, 0.1),
    );
    h.ellipse(32.2, 18.3, 2.6, 2.4, shade(H, 29.6, 15.9, 5.2, 4.8, 0.3, 0.1));
    for (let i = 0; i < 6; i++) h.set(26 + i, 5 + Math.round(i * 1.6), MANE[1]!);
  } else {
    h.taper(
      [
        [26, 7],
        [29.5, 3.5],
        [31.5, 2],
      ],
      6,
      4,
      shade(H, 25, 1, 8, 9, 0.3, 0.1),
    );
    h.ellipse(32.6, 3, 2.6, 2.2, shade(H, 30, 0.8, 5.2, 4.4, 0.3, 0.12));
    h.ellipse(34.6, 4.4, 1.4, 1.5, H[2]!);
    for (let i = 0; i < 5; i++) h.set(25 + i, 5 - Math.round(i * 0.8), MANE[1]!);
  }
  // The near legs, dark at the fetlock, and the hooves.
  h.rect(7, 12, 3, 8, (x, y) => (y > 16 ? MANE[2]! : H[x === 7 ? 3 : 2]!));
  h.rect(23, 12, 3, 8, (x, y) => (y > 16 ? MANE[2]! : H[x === 23 ? 3 : 2]!));
  h.rect(7, 20, 3, 1, MANE[0]!).rect(23, 20, 3, 1, MANE[0]!);
  // His blanket, blue hemmed in gold, and the saddle.
  h.rect(12, 4, 9, 6, (x, y) => (y === 9 ? GOLD[3]! : BLUE[x < 15 ? 3 : 2]!));
  h.rect(14, 3, 5, 2, rows(WOOD, 3, [3, 2]));
  h.outline(INK);
  h.set(16, 10, STEEL[4]!).set(16, 11, STEEL[3]!);
  if (grazing) h.set(31, 16, INK);
  else h.set(32, 2, INK);
  return h;
}

type TentState = "up" | "abandoned" | "fallen";

/** His pavilion: a round tent striped blue and white, with a gold valance (pulled down in the small hours). */
function pavilion(state: TentState): Pix {
  const t = new Pix(30, 21);
  if (state === "fallen") {
    t.line(5, 20, 21, 5, 1, WOOD[2]!);
    t.poly(
      [
        [1, 20.5],
        [5, 14],
        [13, 11.5],
        [22, 13.5],
        [29, 20.5],
      ],
      (x, y) => ramp(Math.floor(x / 3) % 2 ? BLUE : LINEN, 0.7 - (y - 11) * 0.05 - (x / 30) * 0.3, x, y),
    );
    for (const [x, y] of [
      [9, 16],
      [17, 15],
      [22, 18],
    ] as const)
      t.set(x, y, null).set(x + 1, y, null);
    t.outline(INK);
    return t;
  }
  // The walls, round, in stripes, lit from the left.
  for (let y = 9; y <= 20; y++)
    for (let x = 3; x <= 26; x++) {
      const u = (x - 3) / 23;
      const light = u < 0.3 ? 0.86 : 0.86 - (u - 0.3) * 0.95;
      t.set(x, y, ramp(Math.floor((x - 3) / 3) % 2 ? BLUE : LINEN, light, x, y));
    }
  // The roof: a cone of stripes up to the pole.
  for (let y = 1; y <= 9; y++) {
    const half = 1 + ((y - 1) * 13) / 8;
    for (let x = Math.floor(15 - half); x <= Math.ceil(15 + half); x++) {
      if (Math.abs(x + 0.5 - 15.5) > half) continue;
      const stripe = Math.floor(((x + 0.5 - 15.5) / Math.max(1, y)) * 2.2 + 20) % 2;
      const u = (x - (15 - half)) / (2 * half);
      t.set(x, y, ramp(stripe ? BLUE : LINEN, u < 0.35 ? 0.9 : 0.9 - (u - 0.35) * 0.9, x, y));
    }
  }
  // A scalloped valance along the eaves.
  for (let x = 2; x <= 28; x++) {
    t.set(x, 9, GOLD[3]!);
    if (x % 3 !== 1) t.set(x, 10, BLUE[1]!);
  }
  // The door, open on a dark inside.
  t.poly(
    [
      [12, 20.5],
      [15.5, 12],
      [19, 20.5],
    ],
    "#0c0a11",
  );
  t.line(12, 20, 15, 13, 1, LINEN[2]!).line(19, 20, 16, 13, 1, BLUE[1]!);
  if (state === "abandoned") t.set(13, 18, LINEN[1]!).set(18, 17, null);
  t.set(15, 0, GOLD[4]!);
  t.outline(INK);
  return t;
}

// ---- the tower -------------------------------------------------------------------------------

interface Tower {
  /** The window opening: left, top, width, height. */
  win: { x: number; y: number; w: number; h: number };
  sill: number;
}

/** The princess's stone tower: a round keep of stone with a slate cone, no door, one high window. */
function tower(c: Ctx, px: Pix, x0: number, w: number, top: number, base: number): Tower {
  const late = c.part === "midnight";
  const cyl = (x: number) => {
    const u = (x - x0 + 0.5) / w;
    return u < 0.3 ? 0.7 + (u / 0.3) * 0.3 : 1 - ((u - 0.3) / 0.7) * 0.82;
  };
  // Stones laid in courses, each one lit along its top edge on the sunny side.
  for (let y = top; y < base; y++)
    for (let x = x0; x < x0 + w; x++) {
      const row = Math.floor((y - top) / 3);
      const inRow = (y - top) % 3;
      const shift = row % 2 ? 3 : 0;
      const bx = Math.floor((x - x0 + shift) / 6);
      const inBrick = (x - x0 + shift) % 6;
      let t = cyl(x) * 0.78 + 0.1 + ((hash(bx, row) % 5) - 2) * 0.035;
      if (inRow === 2 || inBrick === 5) t -= 0.2;
      else if (inRow === 0 && (x - x0) / w < 0.6) t += 0.08;
      px.set(x, y, ramp(STONE, t, x, y));
    }
  // A plinth at the foot.
  for (let y = base - 4; y < base; y++)
    for (let x = x0 - 1; x < x0 + w + 1; x++) px.set(x, y, ramp(STONE, (y === base - 4 ? 0.2 : 0) + cyl(Math.max(x0, Math.min(x0 + w - 1, x))) * 0.6 + 0.05, x, y));
  // The slate roof: a cone in rows of scalloped tiles, eaves overhanging the wall.
  const cx = x0 + w / 2;
  const apex = top - 18;
  const half0 = w / 2 + 3;
  for (let y = apex; y <= top; y++) {
    const k = (y - apex) / (top - apex);
    const half = 0.6 + k * half0;
    for (let x = Math.floor(cx - half); x < Math.ceil(cx + half); x++) {
      if (Math.abs(x + 0.5 - cx) > half) continue;
      const u = (x + 0.5 - (cx - half)) / (2 * half);
      const light = u < 0.3 ? 0.62 + (u / 0.3) * 0.38 : 1 - ((u - 0.3) / 0.7) * 0.85;
      const scallop = (y - apex) % 3 === 2 && (x + Math.floor((y - apex) / 3)) % 3 !== 0;
      px.set(x, y, ramp(SLATE, light * 0.85 + 0.1 - (scallop ? 0.24 : 0), x, y));
    }
  }
  for (let x = Math.floor(cx - half0); x < Math.ceil(cx + half0); x++) px.set(x, top + 1, STONE[0]!);
  // Finial and flagpole.
  px.rect(Math.floor(cx) - 1, apex - 2, 2, 2, GOLD[3]!).set(Math.floor(cx) - 1, apex - 2, GOLD[4]!);
  px.rect(Math.floor(cx) - 1, apex - (late ? 4 : 9), 1, late ? 2 : 7, WOOD[1]!);
  // The window: an arch of pale voussoirs around a dark opening, and a deep sill.
  const ww = 12;
  const wh = 14;
  const wx = Math.round(cx - ww / 2);
  const wy = top + 6;
  const arch = 5;
  const inside = (x: number, y: number) => {
    if (x < wx || x >= wx + ww || y < wy || y >= wy + wh) return false;
    if (y >= wy + arch) return true;
    const dx = (x + 0.5 - (wx + ww / 2)) / (ww / 2);
    const dy = (y + 0.5 - (wy + arch)) / arch;
    return dx * dx + dy * dy <= 1;
  };
  for (let y = wy - 2; y < wy + wh; y++)
    for (let x = wx - 2; x < wx + ww + 2; x++) {
      if (inside(x, y)) {
        // The room inside: the left jamb takes a little light.
        px.set(x, y, x === wx || (x === wx + 1 && y > wy + arch) ? STONE[2]! : x === wx + ww - 1 ? STONE[0]! : "#0c0a11");
        continue;
      }
      const near = inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x + 1, y + 1) || inside(x - 1, y + 1) || inside(x, y + 2);
      if (near) px.set(x, y, ramp(STONE, 0.95 - (x - wx) / (ww * 2.2), x, y));
    }
  px.rect(Math.floor(cx) - 1, wy - 2, 2, 2, STONE[6]!);
  const sill = wy + wh;
  px.rect(wx - 2, sill, ww + 4, 1, cols(STONE, wx - 2, [6, 6, 5, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2]));
  px.rect(wx - 2, sill + 1, ww + 4, 1, STONE[2]!);
  px.rect(wx - 1, sill + 2, ww + 2, 1, STONE[0]!);
  // An arrow slit lower down.
  px.rect(x0 + 5, base - 16, 1, 5, VOID);
  // Ivy up the shady side (dead by the small hours), and moss along the foot.
  const iv = late ? BARK : LEAF;
  let ix = x0 + w - 3;
  for (let y = base - 2; y > top + 8; y--) {
    ix += hash(ix, y) % 5 === 0 ? (hash(y, ix) % 2 ? 1 : -1) : 0;
    ix = clampI(ix, x0 + w - 6, x0 + w - 1);
    px.set(ix, y, iv[1]!);
    if (y % 3 === 0) px.rect(ix + (y % 2 ? 1 : -2), y - 1, 2, 2, iv[late ? 2 : 4]!).set(ix + (y % 2 ? 1 : -2), y - 1, iv[late ? 3 : 5]!);
  }
  for (let x = x0 - 1; x < x0 + w + 1; x++)
    for (let y = base - 6; y < base; y++) if (threshold(x, y) < (y - (base - 6)) / 6 - 0.15 && hash(x, y) % 3) px.set(x, y, ramp(late ? MOLD : LEAF, 0.35 + (y % 2) * 0.1, x, y));
  return { win: { x: wx, y: wy, w: ww, h: wh }, sill };
}

/** The small hours: mould creeping over the stones, streaking down from the eaves and the sill. */
function mould(px: Pix, x0: number, w: number, top: number, base: number, sill: number) {
  const patches: [number, number, number][] = [
    [x0 + 3, base - 10, 7],
    [x0 + w - 4, top + 6, 6],
    [x0 + w / 2 + 3, sill + 6, 5],
    [x0 + 4, top + 16, 5],
    [x0 + w - 6, base - 20, 6],
  ];
  for (let y = top; y < base; y++)
    for (let x = x0 - 1; x < x0 + w + 1; x++) {
      if (!px.get(x, y)) continue;
      let k = 0;
      for (const [cx, cy, r] of patches) k = Math.max(k, 1 - Math.hypot(x - cx, (y - cy) * 0.8) / r);
      // Streaks running down the wall.
      if ((x * 5) % 7 === 0 && y > top + 2) k = Math.max(k, 0.35 - ((y - top) % 11) * 0.03);
      if (k > threshold(x, y) * 0.9) px.set(x, y, MOLD[Math.min(3, Math.floor(k * 3 + (hash(x, y) % 2)))]!);
    }
  // A crack down from the window.
  let cx = Math.round(x0 + w / 2 - 2);
  for (let y = sill + 3; y < sill + 16 && y < base; y++) {
    cx += hash(cx, y) % 3 === 0 ? 1 : hash(y, cx) % 4 === 0 ? -1 : 0;
    px.set(cx, y, VOID);
  }
}

/** The long cloth she climbed down: bedsheets twisted and knotted into a rope, from the sill to the grass. */
function cloth(c: Ctx, x: number, from: number, to: number): string {
  const late = c.part === "midnight";
  const L = c.part === "night" ? MOONLIT : LINEN;
  const pics = [0, 1].map((f) => {
    const px = new Pix(x + 10, to + 2);
    const at = (y: number) => {
      const k = (y - from) / Math.max(1, to - from);
      return x + Math.round(Math.sin(k * Math.PI * 1.4) * 1.3 + (f ? k * k * 1.8 : 0));
    };
    // Draped over the sill.
    px.rect(x - 3, from - 1, 6, 1, L[4]!).rect(x - 2, from, 4, 1, L[3]!);
    for (let y = from + 1; y < to - 1; y++) {
      const cx = at(y);
      const i = y - from;
      if (i % 9 === 4 || i % 9 === 5) {
        // A knot tying one sheet to the next.
        const top = i % 9 === 4;
        px.rect(cx - 2, y, 5, 1, top ? L[4]! : L[2]!).set(cx - 2, y, L[3]!).set(cx + 2, y, L[1]!);
        continue;
      }
      // The twist: a fold of shadow winding down across the rope.
      const fold = i % 3;
      for (let d = 0; d < 3; d++) {
        if (late && y > to - 8 && (d + y) % 3 === 0) continue;
        px.set(cx - 1 + d, y, d === fold ? L[1]! : d === 0 ? L[4]! : L[3]!);
      }
    }
    // Heaped where it reaches the grass.
    const end = at(to - 1);
    px.rect(end - 2, to - 1, 6, 1, L[3]!).set(end - 2, to - 1, L[4]!);
    px.rect(end - 3, to, 8, 1, L[2]!).set(end - 3, to, L[3]!);
    return px;
  });
  return frames(c, pics, 0, 0, 3.2, 0, L !== MOONLIT);
}

/**
 * Foliage the way pixel artists paint it: round puffs of leaves on a loose grid, each lit on its
 * upper left, the lower ones overlapping the upper, darker toward the bottom of the whole mass.
 */
function puffs(g: Pix, pal: readonly string[], cx: number, cy: number, rx: number, ry: number, sun: (y: number) => number, seed: number, size = 4) {
  const r = rng(seed);
  const spots: [number, number, number][] = [];
  const sy = size * 1.05;
  const sx = size * 1.2;
  for (let py = cy - ry, row = 0; py <= cy + ry; py += sy, row++)
    for (let px = cx - rx + (row % 2 ? sx / 2 : 0); px <= cx + rx; px += sx) {
      const jx = px + (r() - 0.5) * size * 0.6;
      const jy = py + (r() - 0.5) * size * 0.5;
      if (((jx - cx) / rx) ** 2 + ((jy - cy) / ry) ** 2 > 1) continue;
      spots.push([jx, jy, size * (0.8 + r() * 0.35)]);
    }
  spots.sort((a, b) => a[1] - b[1]);
  for (const [px, py, pr] of spots) {
    const light = sun(py);
    g.ellipse(px, py, pr, pr * 0.9, (x, y) => {
      const d = Math.hypot(x + 0.5 - (px - pr * 0.38), (y + 0.5 - (py - pr * 0.42)) * 1.1) / (pr * 1.55);
      const t = Math.max(0, Math.min(1, (1 - d) * light));
      if (t > 0.78 && hash(x, y) % 4 === 0) return pal[pal.length - 1]!;
      return pal[Math.min(pal.length - 2, 1 + Math.floor(t * (pal.length - 2)))]!;
    });
  }
}

/** A dark edge only below and to the right of the leaves, the side away from the light. */
function shadowEdge(g: Pix, color: string) {
  const add: [number, number][] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (!g.get(x, y) && (g.get(x, y - 1) || g.get(x - 1, y))) add.push([x, y]);
  for (const [x, y] of add) g.set(x, y, color);
}

// ---- the oak ---------------------------------------------------------------------------------

/** The great oak's roots, trunk and limbs (and, withered, its twigs). Returns the limbs. */
function oak(c: Ctx, px: Pix, tx: number, gy: number): Pt[][] {
  const late = c.part === "midnight";
  const bark: Fill = (x, y) => {
    const u = (x - (tx - 13)) / 26;
    let t = u < 0.3 ? 0.62 + u : 0.92 - (u - 0.3) * 1.05;
    if ((x * 7 + Math.floor(y / 5) * 3) % 11 === 0) t -= 0.28;
    else if ((x * 5 + Math.floor(y / 9)) % 17 === 0) t += 0.12;
    return ramp(BARK, t, x, y);
  };
  // Roots gripping the ground.
  px.taper(
    [
      [tx - 5, gy - 12],
      [tx - 15, gy - 3],
      [tx - 27, gy + 1],
    ],
    9,
    2,
    bark,
  );
  px.taper(
    [
      [tx + 5, gy - 12],
      [tx + 15, gy - 3],
      [tx + 25, gy + 1],
    ],
    9,
    2,
    bark,
  );
  px.taper(
    [
      [tx - 1, gy - 6],
      [tx - 8, gy + 1],
    ],
    5,
    2,
    bark,
  );
  // The trunk, then the great limbs and a low bough.
  px.taper(
    [
      [tx, gy + 1],
      [tx - 2, gy - 32],
      [tx + 1, gy - 64],
    ],
    26,
    15,
    bark,
  );
  const limbs: Pt[][] = [
    [
      [tx - 3, gy - 58],
      [tx - 22, gy - 86],
      [tx - 56, gy - 108],
      [tx - 96, gy - 118],
    ],
    [
      [tx + 3, gy - 60],
      [tx + 16, gy - 94],
      [tx + 30, gy - 124],
    ],
    [
      [tx, gy - 62],
      [tx - 5, gy - 112],
      [tx - 12, gy - 152],
    ],
    [
      [tx - 6, gy - 46],
      [tx - 24, gy - 56],
      [tx - 44, gy - 60],
    ],
  ];
  limbs.forEach((l, i) => px.taper(l, i === 3 ? 7 : i === 0 ? 12 : 11, 2.5, bark));
  // A hollow in the trunk (someone lives in it).
  px.ellipse(tx + 3, gy - 40, 3, 4.5, VOID);
  if (late) {
    // Bare and twisted: twigs clawing out from every limb.
    const r = rng(91);
    for (const l of limbs)
      for (let i = 1; i < l.length; i++) {
        const [x, y] = l[i]!;
        for (let k = 0; k < 3; k++) {
          const a = -Math.PI / 2 + (r() - 0.5) * 2.4;
          const len = 8 + r() * 14;
          const mid: Pt = [x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * len * 0.5];
          px.taper([[x, y], mid, [x + Math.cos(a) * len, y + Math.sin(a) * len]], 2.4, 1, BARK[2]!);
        }
      }
    // A long crack down the trunk.
    let cx = tx - 3;
    for (let y = gy - 60; y < gy - 2; y++) {
      cx += hash(cx, y) % 4 === 0 ? 1 : hash(y, cx) % 5 === 0 ? -1 : 0;
      px.set(cx, y, VOID);
    }
  }
  return limbs;
}

/** The leaves for the hour: green (or the season's), gold at golden hour, gold dimmed all night. */
function leavesFor(c: Ctx): { pal: readonly string[]; grade: Grade } {
  if (c.part === "golden") return { pal: GOLDLEAF, grade: c.grade };
  if (c.part === "night") return { pal: GOLDLEAF, grade: dimGold() };
  return { pal: c.p.look.season === "autumn" ? AUTUMN : LEAF, grade: c.grade };
}

/** The oak's crown in leaf: clumps of puffs in three groups that move with the wind. */
function crown(c: Ctx, w: number, h: number, tx: number, gy: number): string {
  const clumps: [number, number, number, number][] = [
    [tx - 104, gy - 116, 15, 10],
    [tx - 82, gy - 128, 19, 13],
    [tx - 58, gy - 112, 17, 11],
    [tx - 60, gy - 146, 21, 15],
    [tx - 30, gy - 166, 23, 16],
    [tx - 32, gy - 128, 21, 14],
    [tx + 4, gy - 178, 22, 15],
    [tx + 6, gy - 142, 23, 16],
    [tx + 30, gy - 160, 19, 14],
    [tx + 30, gy - 120, 17, 12],
    [tx - 8, gy - 104, 17, 10],
    [tx - 40, gy - 98, 14, 9],
  ];
  const { pal, grade } = leavesFor(c);
  const top = gy - 198;
  const y0 = Math.max(0, top - 4);
  const bh = Math.max(1, Math.min(h, gy - 80) - y0);
  const groups = [new Pix(w, bh), new Pix(w, bh), new Pix(w, bh)];
  // The top of the crown takes the light; underneath is deep shade.
  const sun = (y: number) => 1.18 - ((y + y0 - top) / (gy - 90 - top)) * 0.62;
  clumps.forEach(([cx, cy, rx, ry], i) => puffs(groups[i % 3]!, pal, cx, cy - y0, rx, ry, sun, 300 + i));
  for (const g of groups) {
    shadowEdge(g, pal[0]!);
    if (c.p.look.snow) g.snow("#f2f6fb", 2, 5);
    if (c.p.look.season === "spring" && (c.part === "morning" || c.part === "afternoon")) g.map((col, x, y) => (hash(x, y) % 31 === 0 && pal.indexOf(col) > 2 ? (x % 2 ? "#f4c8d8" : "#fff4f8") : col));
  }
  return groups.map((g, i) => nudge(c, out(c, g, 0, y0, "", grade), [2.4, 3.2, 2.8][i]!, [0, 0.8, 1.6][i]!)).join("");
}

/** Leaves coming down from the crown, in the colour of the hour. */
function fallingLeaves(c: Ctx, count: number, x0: number, y0: number, spread: number, fall: number): string {
  if (!c.animated) return "";
  const { pal, grade } = leavesFor(c);
  let s = "";
  for (let i = 0; i < count; i++) {
    const leaf = new Pix(2, 2).set(0, 0, pal[5]!).set(1, 1, pal[4]!);
    s += drift(c, out(c, leaf, Math.round(x0 + (i * spread) / Math.max(1, count - 1)), y0 + (i % 3) * 6, "", grade), -(10 + i * 6) * c.u, (fall + i * 6) * c.u, 7 + i * 1.3, i * 2.4, "leaf");
  }
  return s;
}

// ---- little lives ----------------------------------------------------------------------------

/**
 * Something that flits about a spot and comes back (a butterfly, a bat, a firefly): around three
 * points, in pixel steps. Fireflies also blink as they go.
 */
function wander(c: Ctx, body: string, path: [Pt, Pt, Pt], duration: number, delay: number, cls: "wander" | "firefly" = "wander"): string {
  if (!c.animated) return cls === "firefly" ? "" : body;
  const u = c.u;
  let from: Pt = [0, 0];
  let seg = 1;
  for (const pt of path) {
    seg = Math.max(seg, Math.abs(pt[0] - from[0]), Math.abs(pt[1] - from[1]));
    from = pt;
  }
  const [a, b, d] = path;
  return `<g${c.p.move(`px-${cls}`, undefined, delay, duration, `--ax:${a[0] * u}px;--ay:${a[1] * u}px;--bx:${b[0] * u}px;--by:${b[1] * u}px;--cx:${d[0] * u}px;--cy:${d[1] * u}px;--n:${Math.round(seg)}`)}>${body}</g>`;
}

/** Butterflies about the flowers, wings beating. */
function butterflies(c: Ctx, spots: Pt[], seed: number): string {
  const r = rng(seed);
  const colors = ["#f6e27a", "#f2efe6", "#8fb6f0", "#f0a0c8"];
  return spots
    .map(([x, y], i) => {
      const col = colors[Math.floor(r() * colors.length)]!;
      const pics = BUTTERFLY.map((rowsOf) => grid(rowsOf, { w: col, o: "#2a1e18" }));
      const path: [Pt, Pt, Pt] = [
        [Math.round(8 + r() * 8), -Math.round(6 + r() * 8)],
        [Math.round(-4 + r() * 8), -Math.round(14 + r() * 8)],
        [-Math.round(8 + r() * 8), -Math.round(4 + r() * 6)],
      ];
      return wander(c, frames(c, pics, x, y, 0.4, i * 0.1), path, 9 + r() * 5, r() * 6);
    })
    .join("");
}

/** Fireflies: a spark that drifts and blinks, keeping its own light. */
function fireflies(c: Ctx, count: number, x0: number, x1: number, y0: number, y1: number, seed: number): string {
  if (!c.animated) return "";
  const r = rng(seed);
  let s = "";
  for (let i = 0; i < count; i++) {
    const spark = new Pix(1, 1).set(0, 0, i % 3 ? "#e8ff8a" : "#fff6b0");
    const x = Math.round(x0 + r() * (x1 - x0));
    const y = Math.round(y0 + r() * (y1 - y0));
    const path: [Pt, Pt, Pt] = [
      [Math.round(4 + r() * 8), -Math.round(3 + r() * 6)],
      [Math.round(-2 + r() * 6), -Math.round(8 + r() * 8)],
      [-Math.round(4 + r() * 8), -Math.round(2 + r() * 5)],
    ];
    s += wander(c, glow(c, spark, x, y), path, 6 + r() * 5, r() * 8, "firefly");
  }
  return s;
}

/** Bats out of the eaves after dark, flitting about. */
function bats(c: Ctx, spots: Pt[], seed: number): string {
  if (!c.animated) return "";
  const r = rng(seed);
  return spots
    .map(([x, y], i) => {
      const pics = BAT.map((b) => grid(b, { "#": "#14101c", o: "#2a2234" }));
      const path: [Pt, Pt, Pt] = [
        [Math.round(14 + r() * 10), Math.round(4 + r() * 6)],
        [Math.round(r() * 10), Math.round(12 + r() * 8)],
        [-Math.round(12 + r() * 8), Math.round(2 + r() * 6)],
      ];
      return wander(c, frames(c, pics, x, y, 0.3, i * 0.1, false), path, 5 + r() * 3, r() * 4);
    })
    .join("");
}

/** A pair of eyes in the dark that blink now and then (the owl in the oak). */
function eyes(c: Ctx, x: number, y: number, delay: number): string {
  const e = new Pix(3, 1).set(0, 0, "#ffd84a").set(2, 0, "#ffd84a");
  const body = glow(c, e, x, y);
  return c.animated ? `<g${c.p.move("px-wink", undefined, delay, 5.5)}>${body}</g>` : body;
}

/** A lantern hanging from (x, y), swinging a pixel each way; lit, it lights what's near. */
function hangingLantern(c: Ctx, x: number, y: number, lit: boolean, w: number, h: number): string {
  const pics = [0, 1].map((f) => {
    const p = new Pix(w, h);
    for (let i = 0; i < 4; i++) p.set(x + (f && i > 1 ? 1 : 0), y + i, STEEL[1]!);
    p.stamp(lantern(lit), x - 2 + f, y + 4);
    return p;
  });
  return frames(c, pics, 0, 0, 3.2, 0, !lit);
}

/** A light thrown on a wall or the ground by a fire or a lamp (it flickers with the flames). */
function lightPool(c: Ctx, x: number, y: number, r: number, strength: number, color = "#ff9a3c"): string {
  const s = halo(x * c.u, y * c.u, r * c.u, color, strength);
  return c.animated ? `<g${c.p.move("px-flicker", undefined, -(x % 7) * 0.13, 1.2)}>${s}</g>` : s;
}

// ---- the drawings ----------------------------------------------------------------------------

/** Notes rising from the harp toward the princess. */
function song(c: Ctx, x: number, y: number): string {
  if (!c.animated) return "";
  let s = "";
  for (let i = 0; i < 4; i++) {
    const note = glyph(NOTE, i % 2 ? GOLD[4]! : LINEN[4]!);
    s += drift(c, glow(c, note, x - 2 + (i % 2) * 3, y - 8), -(14 + i * 4) * 2, -(26 + (i % 3) * 6) * 2, 4.8, i * 1.2, "song");
  }
  return s;
}

/** Birds crossing the sky, wings beating. */
function birds(c: Ctx, count: number, x0: number, y0: number, span: number, seed: number): string {
  if (!c.animated) return "";
  const r = rng(seed);
  let s = "";
  for (let i = 0; i < count; i++) {
    const pics = BIRD.map((b) => glyph(b, c.part === "midnight" ? CROW[0]! : "#2a2438"));
    const y = Math.round(y0 + r() * 10);
    const x = Math.round(x0 + r() * 12);
    s += `<g${c.p.move("px-fly", undefined, Math.round(r() * 90) / 10, 18 + Math.round(r() * 8), `--dx:${span * c.u}px`)}>${frames(c, pics, x, y, 0.6, Math.round(r() * 3) / 10)}</g>`;
  }
  return s;
}

/** Something for the special days, standing on the ground at (x, y). */
function festive(c: Ctx, px: Pix, x: number, y: number) {
  const day = c.p.look.celebration;
  if (!day) return;
  if (day === "halloween") {
    const pumpkin = grid(PUMPKIN, { g: GRASS[3]!, o: "#7a2c0c", "1": "#c4561a", "2": "#e8822a", "3": "#f5a640", e: FIRE[4]!, m: FIRE[3]! });
    px.stamp(pumpkin, x - 3, y - pumpkin.h);
  } else if (day === "easter") {
    for (const [dx, col] of [
      [-4, "#f4b8d0"],
      [0, "#a8d8f0"],
      [4, "#f8e08a"],
    ] as const)
      px.ellipse(x + dx, y - 2, 1.4, 2, col).set(x + dx, y - 3, "#ffffff");
  } else if (day === "valentine") {
    px.stamp(glyph(HEART, BLOOD[3]!), x - 3, y - 8);
  } else {
    // A little pennant on a stick, in the day's colours.
    const col = day === "christmas" ? "#c8302c" : day === "birthday" ? "#e8a838" : GOLD[4]!;
    px.rect(x, y - 10, 1, 10, WOOD[2]!);
    px.poly(
      [
        [x + 1, y - 10],
        [x + 7, y - 8],
        [x + 1, y - 6],
      ],
      col,
    );
    if (day === "christmas") px.set(x, y - 11, GOLD[4]!).set(x + 3, y - 8, "#2f7d48");
  }
}

/** The corner of the sidebar: the princess's tower on the plain. */
export function medievalCorner(p: Paint): string {
  const c = ctx(p, 11);
  const W = 136;
  const H = 70;
  const { part } = c;
  const x0 = 92;
  const tw = 24;
  const base = 62;
  const top = 27;
  const ground = (x: number) => base - 1 + Math.round(Math.sin(x * 0.11) * 0.7 + Math.sin(x * 0.037 + 1) * 1.1);
  const shrubs = [
    { x: 22, w: 16, h: 9 },
    { x: 60, w: 12, h: 7 },
    { x: 128, w: 10, h: 6 },
  ];
  if (part === "night") for (const b of shrubs.slice(0, 2)) c.fires.push({ x: b.x, y: ground(b.x) - b.h, r: 30 });
  // Hills far behind, a darker one nearer (too far off for the fires to light).
  const hills = new Pix(W, H);
  for (let x = 0; x < W; x++) {
    const far = 44 + Math.round(Math.sin(x * 0.05 + 0.6) * 3 + Math.sin(x * 0.12) * 1.2);
    const near = 52 + Math.round(Math.sin(x * 0.07 + 2.4) * 2.5);
    for (let y = far; y < H; y++) hills.set(x, y, y === far ? "#2c4a5a" : y < near ? "#1e3242" : y === near ? "#2c5040" : "#1a3a30");
  }
  hills.map(c.grade);
  const px = new Pix(W, H);
  meadow(c, px, ground);
  // On a snow day she builds her snowman at the tower's foot, where the middle bush grows; in a
  // storm she dances there in the mud with the little dragon.
  const snowy = snowDay(c);
  const stormy = stormDance(c);
  flowers(c, px, ground, 4, stormy ? 40 : x0 - 6, 7, 3);
  flowers(c, px, ground, x0 + tw + 3, W - 2, 6, 4);
  const embers = new Pix(W, H);
  if (stormy) mudGround(px, ground, 44, 86);
  shrubs.forEach((b, i) => {
    if (!((snowy || stormy) && i === 1)) bush(c, px, b.x, ground(b.x) + 1, b.w, b.h, part === "midnight" ? "burnt" : part === "night" && i < 2 ? "burning" : "leaf", embers);
  });
  if (snowy) footprints(px, 74, x0 + 4, ground);
  else if (stormy) footprints(px, 78, x0 + 4, (x) => ground(x) + 2, [MUD[2]!, MUD[3]!]);
  festive(c, px, 74, ground(74) + 1);
  const t = tower(c, px, x0, tw, top, base);
  lightUp(c, px);
  if (part === "midnight") mould(px, x0, tw, top, base, t.sill);
  let s = hills.svg(0, 0, c.u) + px.svg(0, 0, c.u) + glow(c, embers);
  // Who is (or isn't) at the window.
  const { win } = t;
  if (snowy) {
    const small = snowDaySmall(part);
    s += frames(c, [small.man[0]!, small.man[1]!, small.man[2]!], 66, ground(70) - 11, 9);
    s += `<g${p.actor("princess", [57 * c.u, (ground(56) - 8) * c.u])}>${frames(c, small.girl, 52, ground(56) - 15, 1.6)}</g>`;
  } else if (stormy) {
    s += stormDanceSmall(c, 52, 68, ground(60) + 1);
  } else if (awake(part)) {
    const girl = grid(PRINCESS, { j: GOLD[4]!, i: GOLD[3]!, Y: "#f2cf62", y: "#d49a34", z: "#9a5e1e", K: "#efb894", k: "#cf8a68", e: "#2a1830", m: "#c04a62", P: "#e584b0", Q: "#bd4f8c", R: "#8a2f6c", S: "#561e4c" });
    if (part !== "morning") girl.set(8, 5, "#9fd0ff");
    if (part === "golden") girl.set(8, 6, "#9fd0ff");
    s += `<g${p.actor("princess", [(win.x + win.w / 2) * c.u, (win.y + 6) * c.u])}>${out(c, girl, win.x + 1, win.y + 1)}</g>`;
  }
  if (part === "night" || part === "midnight") s += cloth(c, win.x + win.w - 3, t.sill, ground(win.x + win.w - 3));
  // The pennant on the roof, flying.
  const fx = Math.floor(x0 + tw / 2);
  const flag = [0, 1].map((f) => {
    const g = new Pix(W, H);
    const tip = f ? 1 : 0;
    const col = part === "midnight" ? LINEN[1]! : BLUE[3]!;
    g.poly(
      [
        [fx, top - 27],
        [fx + 8, top - 25 + tip],
        [fx, top - 22],
      ],
      (x) => (x > fx + 4 ? col : part === "midnight" ? LINEN[2]! : BLUE[4]!),
    );
    if (part !== "midnight") g.set(fx + 2, top - 25, GOLD[4]!);
    return g;
  });
  if (part !== "midnight") s += frames(c, flag, 0, 0, 0.8);
  else {
    // A crow sits on the broken pole.
    s += out(c, crow(), fx - 8, top - 18 - 11);
  }
  if (part === "morning" || part === "afternoon") s += birds(c, 2, -12, 8, 150, 5);
  if (part === "golden") s += fireflies(c, 3, 4, 80, 50, 62, 7);
  if (part === "night") for (const [i, b] of shrubs.slice(0, 2).entries()) s += fire(c, b.x, ground(b.x) - b.h + 4, i === 1, 3 + i, W, H);
  s += flames(c);
  s += weatherSheets(c, W, H, ["near"]);
  return s;
}

/** The medieval page edge is wider than the other themes': the great oak, the knight and a grown dragon share it. */
export const MEDIEVAL_RAIL_WIDTH = 320;

/** The right side of the page: the great oak, and whoever is under it at this hour. */
export function medievalRail(p: Paint, height: number): string {
  const c = ctx(p, 23);
  const W = MEDIEVAL_RAIL_WIDTH / c.u;
  const RH = Math.round(height / c.u);
  const gy = RH - 12;
  const tx = 130;
  const { part } = c;
  const late = part === "midnight";
  const lit = part === "golden" || part === "night";
  const ground = (x: number) => gy + (x < 30 ? Math.round((30 - x) / 22) : 0);
  // Where the lantern hangs, from the end of the low bough.
  const hook: Pt = [tx - 42, gy - 59];
  if (part === "night") c.fires.push({ x: 20, y: gy - 6, r: 34 }, { x: 64, y: gy - 2, r: 24 }, { x: 152, y: gy - 2, r: 22 });
  if (lit) c.fires.push({ x: hook[0], y: hook[1] + 9, r: 24 });
  const px = new Pix(W, RH);
  meadow(c, px, ground, 0, W);
  // In the storm dance the ground under the oak is churned to mud, and no flowers grow in it.
  const stormy = stormDance(c);
  const [mud0, mud1] = [12, 110];
  if (stormy) {
    mudGround(px, ground, mud0, mud1);
    flowers(c, px, ground, mud1, W - 4, 9, 13);
  } else flowers(c, px, ground, 6, W - 4, 9, 13);
  const embers = new Pix(W, RH);
  if (part === "night" || late) bush(c, px, 20, gy + 1, 16, 9, late ? "burnt" : "burning", embers);
  else bush(c, px, 18, gy + 1, 14, 8);
  oak(c, px, tx, gy);
  // Mushrooms among the roots.
  // (On a snow day the snowman stands where the first two grow.)
  const snowy = snowDay(c);
  for (const [x, dy] of [
    [tx - 21, 0],
    [tx - 17, 1],
    [tx + 19, 0],
  ] as const)
    if (!snowy || x > tx) px.stamp(mushroom(), x - 2, ground(x) - 4 + dy);
  // His shield against the oak: whole in the morning, dented by afternoon, split at golden hour.
  if (awake(part)) px.stamp(shield(part === "morning" ? "fine" : part === "afternoon" ? "dented" : "cracked"), tx + 14, gy - 15);
  // Arrows from golden hour on: in the ground, and one in the shield.
  if (part === "golden") arrow(px, tx + 22, gy - 7, 6, 1);
  if (part === "golden" || part === "night" || late)
    for (const [x, lean, len] of [
      [8, -1, 7],
      [74, 1, 6],
      [96, -1, 7],
      [156, 1, 6],
    ] as const)
      arrow(px, x, ground(x), len, lean);
  if (late) {
    // His shield fallen flat and split in two; the lantern smashed under the bough.
    px.poly(
      [
        [134, gy - 1],
        [146, gy - 3.5],
        [149, gy - 0.5],
        [137, gy + 1],
      ],
      shade(BLUE, 134, gy - 4, 15, 5, 0.4),
    );
    px.poly(
      [
        [150, gy - 2],
        [156, gy - 3],
        [157.5, gy],
        [151, gy + 0.5],
      ],
      shade(BLUE, 150, gy - 3, 8, 4, 0.4),
    );
    px.set(140, gy - 2, GOLD[2]!).set(141, gy - 2, GOLD[2]!).set(142, gy - 2, STEEL[3]!);
    px.rect(hook[0] - 2, gy - 1, 5, 1, STEEL[1]!).set(hook[0] + 3, gy, STEEL[2]!).set(hook[0] - 3, gy, "#3a3a46");
  }
  festive(c, px, 100, gy + 1);
  lightUp(c, px);
  let s = px.svg(0, 0, c.u) + glow(c, embers);
  // The owl in the hollow, watching from golden hour on.
  if (lit || late) s += eyes(c, tx + 2, gy - 41, 1.3);
  if (!late) s += crown(c, W, RH, tx, gy);
  if (!late) s += hangingLantern(c, hook[0], hook[1], lit, W, RH);
  s += stormy ? windGrass(c, W, ground, 7, 17, 0, mud0) + windGrass(c, W, ground, 7, 17, mud1, W) : windGrass(c, W, ground, 7, 17);
  // The story at this hour.
  if (awake(part)) {
    const kx = 30;
    const ky = gy - 59;
    if (stormy) {
      // The dance: the dragon first (lying behind them at golden hour), then the two of them,
      // facing each other, in time: hands held, a twirl, a hop that splashes, a twirl.
      const dragon = dragonDance(c, part === "golden" ? 2 : part === "morning" ? 86 : 84, gy);
      s += `<g${p.actor("dragon", dragon.at)}>${dragon.svg}</g>`;
      const state: KnightState = part === "morning" ? "fine" : part === "afternoon" ? "wounded" : "battered";
      const him = (pose: KnightPose, x: number, hop = 0): Beat => {
        const k = knightStanding(state, pose);
        return { body: mirrored(k.body), blood: mirrored(k.blood), x, y: ky - hop };
      };
      const her = (pose: "hands" | "twirl", x: number, hop = 0): Beat => ({ body: mirrored(princessDance(pose, part)), x, y: gy - 49 - hop });
      s += `<g${p.actor("knight", [44 * c.u, (ky + 26) * c.u])}>${dance(c, [him("hands", 22), him("lift", 22), him("hands", 26, 2), him("lift", 26)])}</g>`;
      s += `<g${p.actor("princess", [66 * c.u, (gy - 26) * c.u])}>${dance(c, [her("hands", 53), her("twirl", 49), her("hands", 57, 2), her("twirl", 53)])}</g>`;
      s += splashes(c, [
        [42, gy - 2],
        [50, gy - 2],
        [64, gy - 2],
        [74, gy - 2],
      ]);
    } else if (part === "golden") {
      // The dragon, full grown, lying behind him; smoke curls from its nostrils.
      const d = dragonGrown();
      const dx = 2;
      const dy = gy - d.h + 1;
      let body = out(c, d, dx, dy);
      if (c.animated)
        for (let i = 0; i < 2; i++) {
          const puff = new Pix(3, 2).set(0, 0, SMOKE[3]!).set(1, 0, SMOKE[2]!).set(1, 1, SMOKE[2]!).set(2, 1, SMOKE[1]!);
          body += drift(c, out(c, puff, dx + 1, dy + 9), -8 * c.u, -16 * c.u, 3.4, i * 1.7, "smoke");
        }
      s += `<g${p.actor("dragon", [(dx + 60) * c.u, (dy + 38) * c.u])}>${body}</g>`;
    }
    // Wounded or not, as the hour has him: on a snow day he only puts the harp down and stands guard.
    if (!stormy) {
      const kn = knightStanding(part === "morning" ? "fine" : part === "afternoon" ? "wounded" : "battered", snowy ? "guard" : "harp");
      const who = snowy
        ? lookAround(c, snowOn(kn.body, 30), kn.blood, kx, ky, 5.6)
        : out(c, kn.body, kx, ky) + frames(c, kn.hands, kx, ky, 1.2) + glow(c, kn.blood, kx, ky);
      s += `<g${p.actor("knight", [(kx + 20) * c.u, (ky + 26) * c.u])}>${who}</g>`;
      if (!snowy) s += song(c, kx + 8, ky + 18);
    }
    if (part !== "golden" && !stormy) {
      const d = part === "morning" ? dragonBaby() : dragonYoung();
      // On a snow day the snowman takes its spot, and the dragon keeps by the knight's back.
      const dx = snowy ? (part === "morning" ? 6 : 0) : part === "morning" ? 78 : 76;
      s += `<g${p.actor("dragon", [(dx + d.w / 2) * c.u, (gy - d.h / 2) * c.u])}>${out(c, d, dx, gy - d.h + 1)}</g>`;
    }
    if (part !== "morning") {
      // His blood on the grass at his feet.
      const drops = new Pix(14, 2);
      drops.set(2, 0, BLOOD[2]!).set(6, 1, BLOOD[1]!).set(9, 0, BLOOD[2]!);
      if (part === "golden") drops.set(4, 1, BLOOD[2]!).set(12, 1, BLOOD[1]!).set(0, 1, BLOOD[1]!).set(7, 0, BLOOD[3]!);
      s += glow(c, drops, kx + 9, gy);
    }
    if (snowy) {
      // She packs the snow and pats it into shape while the snowman goes up a ball at a time.
      // The finished one comes first, so it's the one that shows when the art is still.
      s += frames(c, [snowman(3), snowman(0), snowman(1), snowman(2)], 89, gy - 29, 16);
      s += `<g${p.actor("princess", [84 * c.u, (gy - 30) * c.u])}>${frames(c, [princessOut("high", part), princessOut("low", part)], 72, gy - 45, 1.6)}</g>`;
    }
  } else if (late) {
    const fallen = knightFallen();
    const kx = 54;
    const ky = gy - 21;
    // His blood pooling out from under him.
    const pool = new Pix(30, 4);
    pool.ellipse(15, 1.6, 14, 1.8, (x, y) => (threshold(x, y) < 0.9 ? BLOOD[(x * 3 + y) % 5 === 0 ? 3 : (x + y) % 3 === 0 ? 1 : 2]! : null));
    pool.set(0, 2, BLOOD[1]!).set(29, 2, BLOOD[2]!);
    s += out(c, harpFallen(), 24, gy - 12) + out(c, fallen.body, kx, ky) + glow(c, pool, kx + 22, gy + 1) + glow(c, fallen.blood, kx, ky);
    // A crow on the bare limb above him.
    s += out(c, crow(), tx - 63, gy - 116);
  }
  // Life under the oak.
  if (awake(part) || part === "night") s += fallingLeaves(c, 4, tx - 96, gy - 104, 100, 84);
  if (part === "morning" || part === "afternoon")
    s += butterflies(
      c,
      [
        [10, gy - 16],
        [96, gy - 24],
      ],
      3,
    );
  if (part === "morning") s += birds(c, 2, -10, Math.max(8, gy - 236), W + 20, 5);
  if (lit) s += fireflies(c, 6, 4, W - 6, gy - 50, gy - 8, 21);
  if (part === "night") s += fire(c, 20, gy - 4, false, 1, W, RH) + fire(c, 64, gy + 1, true, 4, W, RH) + fire(c, 152, gy, true, 2, W, RH);
  s += flames(c);
  return s;
}

/** The ground along the bottom of the page: his pavilion and his horse, the plain burning at night, the dragon's bones in the small hours. */
export function medievalFloor(p: Paint, width: number): string {
  const c = ctx(p, 31);
  const FW = Math.round(width / c.u);
  const FH = 32;
  const { part } = c;
  const late = part === "midnight";
  const top = (x: number) => 20 + Math.round(Math.sin(x * 0.045) * 1.1 + Math.sin(x * 0.13 + 2) * 0.6);
  const r = rng(37);
  const bones = late && FW >= 140;
  // His pavilion near the tower, his horse out on the grass; the oak's side of the page is left to the rail.
  const room = FW - 170;
  const tentX = room >= 150 ? 108 : -1;
  const horseX = room >= 220 ? Math.round(150 + (room - 150) * 0.5) : -1;
  const clear = (x: number, w: number) => (tentX >= 0 && x > tentX - 6 - w / 2 && x < tentX + 36 + w / 2) || (horseX >= 0 && x > horseX - 6 - w / 2 && x < horseX + 42 + w / 2);
  const shrubs: { x: number; w: number; h: number }[] = [];
  for (let x = bones ? 120 : 30 + Math.floor(r() * 30); x < FW - 20; x += 70 + Math.floor(r() * 50)) {
    const b = { x, w: 10 + Math.floor(r() * 6), h: 6 + Math.floor(r() * 3) };
    if (!clear(b.x, b.w)) shrubs.push(b);
  }
  const burning = part === "night" ? shrubs.filter((_, i) => i % 2 === 0) : [];
  for (const b of burning) c.fires.push({ x: b.x, y: top(b.x) - b.h, r: 34 });
  // Grass fires creeping between the bushes.
  const grassFires: number[] = [];
  if (part === "night") for (let x = 60; x < FW - 30; x += 140) if (!shrubs.some((b) => Math.abs(b.x - x) < 20) && !clear(x, 10)) grassFires.push(x);
  for (const x of grassFires) c.fires.push({ x, y: top(x) - 3, r: 22 });
  const px = new Pix(FW, FH);
  meadow(c, px, top);
  flowers(c, px, top, 3, FW - 3, 8, 41);
  for (let x = 12 + Math.floor(r() * 20); x < FW - 8; x += 40 + Math.floor(r() * 60)) {
    // A stone half sunk in the grass.
    const y = top(x) + 2;
    px.ellipse(x, y, 2.5, 1.6, (sx, sy) => ramp(STONE, 0.85 - (sy - y + 1.6) * 0.18 - (sx - x) * 0.05, sx, sy));
  }
  const embers = new Pix(FW, FH);
  for (const b of shrubs) bush(c, px, b.x, top(b.x) + 1, b.w, b.h, late ? "burnt" : burning.includes(b) ? "burning" : "leaf", embers);
  if (bones) px.stamp(skeleton(), 4, top(50) - 26);
  if (tentX >= 0) {
    px.stamp(pavilion(late ? "fallen" : part === "night" ? "abandoned" : "up"), tentX, top(tentX + 15) - 19);
    // A signpost by his pavilion.
    const sx = tentX + 42;
    const sy = top(sx);
    px.rect(sx, sy - 13, 1, 13, WOOD[2]!).set(sx, sy - 13, WOOD[3]!);
    px.poly(
      [
        [sx - 6, sy - 12],
        [sx + 5, sy - 12],
        [sx + 6.5, sy - 10.5],
        [sx + 5, sy - 9],
        [sx - 6, sy - 9],
      ],
      rows(WOOD, sy - 12, [4, 3, 2]),
    );
    if (!late)
      px.poly(
        [
          [sx - 6.5, sy - 7.5],
          [sx - 5, sy - 8],
          [sx + 5, sy - 8],
          [sx + 5, sy - 5],
          [sx - 5, sy - 5],
        ],
        rows(WOOD, sy - 8, [4, 3, 2]),
      );
  }
  festive(c, px, Math.round(FW * 0.4), top(Math.round(FW * 0.4)) + 1);
  lightUp(c, px);
  let s = px.svg(0, 0, c.u) + glow(c, embers);
  s += windGrass(c, FW, top, 9, 43, bones ? 100 : 0);
  // The pavilion's pennant.
  if (tentX >= 0 && !late) {
    const pennant = [0, 1].map((f) => {
      const g = new Pix(8, 4);
      g.poly(
        [
          [0, 0],
          [6 + f, 1 + f * 0.5],
          [0, 3],
        ],
        (x) => (x < 3 ? BLUE[3]! : BLUE[2]!),
      );
      return g;
    });
    s += frames(c, pennant, tentX + 16, top(tentX + 15) - 19, 1.2);
  }
  // His horse grazing (it has bolted by nightfall).
  if (horseX >= 0 && awake(part)) s += frames(c, [horse(true, false), horse(false, true)], horseX, top(horseX + 18) - 20, part === "golden" ? 4.4 : 5.6, 0.7);
  // Rabbits in the morning grass.
  if (part === "morning" || part === "afternoon") {
    const spots = part === "morning" ? [Math.round(FW * 0.3), Math.round(FW * 0.56)] : [Math.round(FW * 0.56)];
    spots.forEach((x, i) => {
      if (clear(x, 8) || x > FW - 180) return;
      const pics = RABBIT.map((g) => grid(g, { "1": FUR[2]!, "2": FUR[3]!, e: INK, w: FUR[4]! }));
      s += frames(c, pics, x, top(x) - 5, 2.2 + i * 0.6, i * 0.5);
    });
  }
  // Crows picking at the bones.
  if (bones) {
    const pecking = [0, 1].map((f) => new Pix(14, 9).stamp(crow(), 0, f));
    s += frames(c, pecking, 30, top(36) - 9, 1.4, 0) + out(c, crow(), 66, top(72) - 8);
  }
  burning.forEach((b, i) => (s += fire(c, b.x, top(b.x) - b.h + 4, i % 2 === 1, 7 + i, FW, FH)));
  for (const x of grassFires) s += fire(c, x, top(x) + 1, true, 20 + x, FW, FH);
  if (part === "golden" || part === "night") s += fireflies(c, 8, 20, Math.max(40, FW - 180), 15, 24, 33);
  s += flames(c);
  return s;
}

/**
 * Rain or snow drifting to the right with the wind, in whole pixels. Each sheet is a large tile of
 * drops repeated over the area; every step of the fall moves the sheet `sx` across and `sy` down,
 * and after `n` steps it has moved exactly one tile, so the loop never shows. Drops sit on a
 * jittered grid (no clumps, no rows). `layers` picks the sheets: far (fainter, slower) and near.
 */
function weatherSheets(c: Ctx, w: number, h: number, layers: readonly ("far" | "near")[]): string {
  const { rain, snow, storm } = c.p.look;
  if (!rain && !snow) return "";
  const u = c.u;
  const { part } = c;
  const [drop, head] = part === "midnight" ? ["#5c5c64", "#90909a"] : part === "night" ? ["#4e5c7e", "#7c8eb6"] : part === "golden" ? ["#a08a84", "#e6cdb0"] : ["#8fa6c8", "#c8d6ee"];
  const [flake, soft] = part === "midnight" ? ["#b4b4bc", "#84848e"] : part === "night" ? ["#e4eaf6", "#a4b0c8"] : part === "golden" ? ["#fff0dc", "#e2c8ae"] : ["#ffffff", "#d4deee"];
  let s = "";
  for (const layer of layers) {
    const near = layer === "near";
    const r = rng(near ? 5 : 9);
    const [sx, sy, n] = snow ? [1, 2, 120] : near ? [3, 9, 40] : [2, 6, 60];
    const tw = sx * n;
    const th = sy * n;
    const tile = new Pix(tw, th);
    const [cols, rowsOf] = snow ? (near ? [3, 6] : [5, 6]) : storm ? (near ? [4, 8] : [6, 9]) : near ? [4, 5] : [6, 6];
    const cw = tw / cols;
    const ch = th / rowsOf;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rowsOf; j++) {
        const x = Math.floor(i * cw + r() * cw);
        const y = Math.floor(j * ch + r() * ch);
        const at = (dx: number, dy: number, color: string) => tile.set((x + dx + tw) % tw, (y + dy + th) % th, color);
        if (snow) {
          // Far flakes are single pixels; near ones a small block or a cross.
          const shape: [number, number, string][] = !near
            ? [[0, 0, r() < 0.5 ? flake : soft]]
            : r() < 0.5
              ? [[0, 0, flake], [1, 0, soft], [0, 1, soft], [1, 1, soft]]
              : [[0, 0, flake], [-1, 0, soft], [1, 0, soft], [0, -1, soft], [0, 1, soft]];
          for (const [dx, dy, color] of shape) at(dx, dy, color);
        } else {
          // A streak leaning with the fall: one across for every three down, the bright end leading.
          const len = near ? 6 : 4;
          for (let k = 0; k < len; k++) at(Math.floor(k / 3), k, k === len - 1 ? head : drop);
        }
      }
    const fill = pattern(tw * u, th * u, tile.svg(0, 0, u));
    const sheet = `<rect x="${-tw * u}" y="${-th * u}" width="${(Math.ceil(w / tw) + 1) * tw * u}" height="${(Math.ceil(h / th) + 1) * th * u}" fill="${fill}" shape-rendering="crispEdges" opacity="${near ? 0.8 : 0.45}"/>`;
    if (!c.animated) {
      s += sheet;
      continue;
    }
    // Rain: 360 (far) and 720 (near) pixels a second; snow 40 and 64; a storm a third faster.
    const duration = (snow ? (near ? 7.5 : 12) : near ? 1 : 2) * (storm ? 0.75 : 1);
    s += `<g${c.p.move("px-pour", undefined, 0, duration, `--dx:${tw * u}px;--dy:${th * u}px;--n:${n}`)}>${sheet}</g>`;
  }
  return s;
}

/** Rain and snow over the whole window (the desktop lays this over everything, under dialogs). */
export function medievalWeather(p: Paint, width: number, height: number): string {
  const c = ctx(p, 97);
  return weatherSheets(c, Math.ceil(width / c.u), Math.ceil(height / c.u), ["far", "near"]);
}

/** The tower's stones as one tile to repeat: courses of dressed blocks, each lit along its top and left. */
function masonry(tw: number, th: number, course: number, seed: number): Pix {
  const tile = new Pix(tw, th);
  const r = rng(seed);
  for (let row = 0; row * course < th; row++) {
    const widths: number[] = [];
    let total = 0;
    while (total < tw) {
      const w = 10 + Math.floor(r() * 9);
      widths.push(w);
      total += w;
    }
    const last = widths.length - 1;
    widths[last] = widths[last]! - (total - tw);
    if (widths[last]! < 6 && last > 0) widths[last - 1] = widths[last - 1]! + widths.pop()!;
    let x0 = row % 2 ? 5 + Math.floor(r() * 5) : Math.floor(r() * 3);
    for (const w of widths) {
      const tone = r() < 0.28 ? 2 : 1;
      const worn = r() < 0.3;
      for (let dy = 0; dy < course; dy++)
        for (let dx = 0; dx < w; dx++) {
          const x = (x0 + dx) % tw;
          const y = row * course + dy;
          if (y >= th) continue;
          let i = tone;
          if (dy === course - 1 || dx === w - 1) i = 0;
          else if (dy === 0 || dx === 0) i = tone + 1;
          else if (worn && hash(x, y) % 5 === 0) i = tone - 1;
          tile.set(x, y, STONE[Math.max(0, i)]!);
        }
      x0 += w;
    }
  }
  return tile;
}

/** Ivy up a wall from the ground: a wandering stem with leaves, `height` pixels tall. */
function ivy(c: Ctx, px: Pix, x: number, bottom: number, height: number, lo: number, hi: number, seed: number) {
  // Ivy stays green (the light warms it at golden hour); only the small hours wither it.
  const pal = c.part === "midnight" ? BARK : LEAF;
  let ix = x;
  for (let y = bottom; y > bottom - height; y--) {
    const h = hash(ix + seed, y);
    if (h % 5 === 0) ix = clampI(ix + (h % 2 ? 1 : -1), lo, hi);
    px.set(ix, y, pal[1]!);
    if (y % 3 === 0) {
      const lx = ix + (y % 2 ? 1 : -2);
      px.rect(lx, y - 1, 2, 2, pal[c.part === "midnight" ? 2 : 4]!).set(lx, y - 1, pal[c.part === "midnight" ? 3 : 5]!);
    }
    if (y % 7 === 0 && c.part !== "midnight") px.set(ix + (y % 2 ? -1 : 1), y + 1, pal[3]!);
  }
}

/**
 * The whole sidebar is the princess's tower: stone from top to bottom, her window high up beside
 * the clock, the door and the meadow at its foot. It is drawn behind the sidebar's words, so the
 * middle stays dark and plain, and the life is at its edges and its foot.
 */
export function medievalPanel(p: Paint, height: number): string {
  const c = ctx(p, 13);
  const W = SCENE_PANEL_WIDTH / c.u;
  const PH = Math.max(160, Math.round(height / c.u));
  const { part } = c;
  const late = part === "midnight";
  // The ground, level with the page's, and the plinth the tower stands on.
  const gy = PH - 12;
  const ground = (x: number) => gy + Math.round(Math.sin(x * 0.11) * 0.6);
  const plinth = gy - 7;
  // Her window, high up on the right beside the clock.
  const win = { x: 101, y: 38, w: 14, h: 16 };
  const sill = win.y + win.h;
  const door = { x: 30, w: 22, h: 30 };
  const shrubs = [
    { x: 12, w: 18, h: 10 },
    { x: 74, w: 14, h: 8 },
    { x: 124, w: 16, h: 9 },
  ];
  const burning = part === "night" ? [0, 2] : [];
  for (const i of burning) c.fires.push({ x: shrubs[i]!.x, y: ground(shrubs[i]!.x) - shrubs[i]!.h, r: 36 });
  const lamps = part === "golden" || part === "night";
  if (lamps) c.fires.push({ x: door.x + door.w + 6, y: plinth - 22, r: 22 });

  // The wall: one tile of stones repeated, then the round of the tower in stepped bands.
  const tile = masonry(64, 28, 7, 5).map(c.grade);
  let s = `<rect x="0" y="0" width="${W * c.u}" height="${PH * c.u}" fill="${pattern(64 * c.u, 28 * c.u, tile.svg(0, 0, c.u))}" shape-rendering="crispEdges"/>`;
  for (let x = 0; x < W; x += 8) {
    const u = (x + 4) / W;
    const dark = u < 0.12 ? 0.2 - u : u < 0.34 ? 0 : (u - 0.34) * 0.75;
    if (dark > 0.02) s += `<rect x="${x * c.u}" y="0" width="${8 * c.u}" height="${PH * c.u}" fill="#06050a" opacity="${dark.toFixed(2)}" shape-rendering="crispEdges"/>`;
  }
  // Firelight and lamplight on the stones.
  if (part === "night") for (const i of burning) s += lightPool(c, shrubs[i]!.x, ground(shrubs[i]!.x) - 8, 46, 0.9);
  if (lamps) s += lightPool(c, door.x + door.w + 6, plinth - 22, 30, part === "night" ? 0.8 : 0.45, "#ffb850");

  // The wall behind the page list stays plain stone (no slits or signs): anything small and
  // upright there reads as part of the list, a caret or a scrollbar.
  const px = new Pix(W, PH);
  // The window: an arch of pale voussoirs, a dark room, shutters folded back, a deep sill.
  const arch = 6;
  const inside = (x: number, y: number) => {
    if (x < win.x || x >= win.x + win.w || y < win.y || y >= win.y + win.h) return false;
    if (y >= win.y + arch) return true;
    const dx = (x + 0.5 - (win.x + win.w / 2)) / (win.w / 2);
    const dy = (y + 0.5 - (win.y + arch)) / arch;
    return dx * dx + dy * dy <= 1;
  };
  for (let y = win.y - 3; y < sill; y++)
    for (let x = win.x - 3; x < win.x + win.w + 3; x++) {
      if (inside(x, y)) {
        px.set(x, y, x === win.x || (x === win.x + 1 && y > win.y + arch) ? STONE[2]! : x === win.x + win.w - 1 ? STONE[0]! : "#0c0a11");
        continue;
      }
      let near = false;
      for (let d = 1; d <= 2 && !near; d++) near = inside(x + d, y) || inside(x - d, y) || inside(x, y + d) || inside(x + 1, y + d) || inside(x - 1, y + d);
      if (near) px.set(x, y, ramp(STONE, 0.95 - (x - win.x) / (win.w * 2.4), x, y));
    }
  px.rect(win.x + win.w / 2 - 1, win.y - 3, 2, 2, STONE[6]!);
  // Shutters folded back against the wall (one hanging loose after dark, broken in the small hours).
  for (const side of [-1, 1]) {
    const sx = side < 0 ? win.x - 9 : win.x + win.w + 3;
    const loose = side > 0 && (part === "night" || late);
    for (let y = 0; y < win.h - 2; y++)
      for (let x = 0; x < 6; x++) {
        if (late && side > 0 && y > win.h - 7 && x > 2) continue;
        const yy = win.y + 2 + y + (loose ? Math.floor(x / 2) : 0);
        px.set(sx + x, yy, x === 0 || x === 5 ? WOOD[1]! : y % 5 === 2 ? STEEL[1]! : WOOD[x < 3 ? 3 : 2]!);
      }
  }
  px.rect(win.x - 3, sill, win.w + 6, 1, cols(STONE, win.x - 3, [6, 6, 5, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 1]));
  px.rect(win.x - 3, sill + 1, win.w + 6, 1, STONE[2]!).rect(win.x - 2, sill + 2, win.w + 4, 1, STONE[0]!);
  // A flower box under the sill.
  px.rect(win.x - 1, sill + 3, win.w + 2, 3, rows(WOOD, sill + 3, [3, 2, 1]));
  for (let x = win.x; x < win.x + win.w; x += 2) {
    px.set(x, sill + 2, late ? BARK[2]! : LEAF[3]!);
    if (!late) px.set(x + (x % 4 ? 0 : 1), sill + 1, BLOOMS[(x >> 1) % BLOOMS.length]!);
    else if (x % 4 === 0) px.set(x, sill + 1, BARK[1]!);
  }
  // Ivy climbing the tower on both sides.
  ivy(c, px, 3, plinth, Math.round(PH * 0.42), 1, 7, 1);
  ivy(c, px, 131, plinth, gy - sill - 18, 127, 134, 2);
  // A wall torch by the door.
  const tx = door.x + door.w + 6;
  const ty = plinth - 24;
  px.rect(tx - 1, ty + 6, 3, 2, STEEL[1]!).rect(tx, ty, 1, 6, late ? BARK[1]! : WOOD[3]!).set(tx, ty, late ? BARK[0]! : WOOD[1]!);
  // The plinth: big dressed stones the tower stands on.
  for (let y = plinth; y < gy + 1; y++)
    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + (y - plinth > 3 ? 7 : 0)) / 14);
      const mortar = y === plinth + 3 || (x + (y - plinth > 3 ? 7 : 0)) % 14 === 13;
      px.set(x, y, ramp(STONE, (y === plinth ? 0.62 : 0.44) + ((hash(bx, y > plinth + 3 ? 1 : 0) % 5) - 2) * 0.04 - (mortar ? 0.2 : 0) - (x / W) * 0.22, x, y));
    }
  // The door: an arch of oak planks banded in iron (smashed in the small hours).
  const dtop = plinth - door.h + 6;
  for (let y = dtop - 2; y < gy; y++)
    for (let x = door.x - 2; x < door.x + door.w + 2; x++) {
      const cx = door.x + door.w / 2;
      const inArch = (xx: number, yy: number) => {
        if (xx < door.x || xx >= door.x + door.w) return false;
        if (yy >= dtop + 8) return true;
        const dx = (xx + 0.5 - cx) / (door.w / 2);
        const dy = (yy + 0.5 - (dtop + 8)) / 8;
        return dx * dx + dy * dy <= 1 && yy >= dtop - 8;
      };
      if (inArch(x, y)) {
        const plank = Math.floor((x - door.x) / 4);
        let col = WOOD[(x - door.x) % 4 === 3 ? 1 : plank % 2 ? 2 : 3]!;
        if ((y - dtop) % 9 === 4 && y > dtop) col = STEEL[1]!;
        if (late && x > cx - 3 && x < cx + 5 && y > dtop + 4 && y < gy - 6 && hash(x, y) % 4) col = "#0c0a11";
        px.set(x, y, col);
      } else if (inArch(x + 1, y) || inArch(x - 1, y) || inArch(x, y + 1) || inArch(x + 1, y + 1) || inArch(x - 1, y + 1)) px.set(x, y, ramp(STONE, 0.8 - (x - door.x) / (door.w * 2), x, y));
    }
  px.set(door.x + door.w - 5, dtop + 17, GOLD[2]!).set(door.x + door.w - 5, dtop + 18, GOLD[3]!);
  // The meadow at its foot, flowers, a stone or two, the bushes.
  meadow(c, px, ground);
  flowers(c, px, ground, 4, W - 3, 6, 19);
  // She's gone down to build her snowman, or to dance in the storm: her footprints lead away from the door.
  if (snowDay(c)) footprints(px, door.x + door.w - 6, W, ground);
  else if (stormDance(c)) footprints(px, door.x + door.w - 6, W, (x) => ground(x) + 2, [MUD[2]!, MUD[3]!]);
  const embers = new Pix(W, PH);
  shrubs.forEach((b, i) => bush(c, px, b.x, ground(b.x) + 1, b.w, b.h, late ? "burnt" : burning.includes(i) ? "burning" : "leaf", embers));
  festive(c, px, 62, ground(62) + 1);
  if (late) {
    // Mould over the stones, a crack down from the window, cobwebs.
    const mouldy = new Pix(W, PH);
    for (const [cx, cy, r] of [
      [6, Math.round(PH * 0.22), 12],
      [124, Math.round(PH * 0.3), 14],
      [110, sill + 14, 10],
      [20, Math.round(PH * 0.62), 13],
      [120, Math.round(PH * 0.72), 15],
      [70, plinth - 6, 18],
    ] as const)
      for (let y = Math.max(0, cy - r); y < Math.min(PH, cy + r); y++)
        for (let x = Math.max(0, cx - r); x < Math.min(W, cx + r); x++) {
          const k = 1 - Math.hypot(x - cx, (y - cy) * 0.8) / r;
          if (k > threshold(x, y) * 0.9) mouldy.set(x, y, MOLD[Math.min(3, Math.floor(k * 3 + (hash(x, y) % 2)))]!);
        }
    px.stamp(mouldy.map((col, x, y) => (px.get(x, y) ? null : col)), 0, 0);
    let cx = win.x + 4;
    for (let y = sill + 4; y < sill + 30; y++) {
      cx += hash(cx, y) % 3 === 0 ? 1 : hash(y, cx) % 4 === 0 ? -1 : 0;
      px.set(cx, y, VOID);
    }
    for (let i = 0; i < 6; i++) px.set(win.x + i, win.y + 6 - i, LINEN[2]!).set(win.x, win.y + i, LINEN[1]!);
  }
  lightUp(c, px);
  s += px.svg(0, 0, c.u) + glow(c, embers);
  if (late) s += mouldLayer(c, W, PH, win, sill);

  // Who is (or isn't) at the window (on a snow day or in a storm she's out under the oak).
  if (awake(part) && !snowDay(c) && !stormDance(c)) {
    const girl = grid(PRINCESS, { j: GOLD[4]!, i: GOLD[3]!, Y: "#f2cf62", y: "#d49a34", z: "#9a5e1e", K: "#efb894", k: "#cf8a68", e: "#2a1830", m: "#c04a62", P: "#e584b0", Q: "#bd4f8c", R: "#8a2f6c", S: "#561e4c" });
    if (part !== "morning") girl.set(8, 5, "#9fd0ff");
    if (part === "golden") girl.set(8, 6, "#9fd0ff");
    const gx = win.x + 2;
    const gyy = win.y + 3;
    s += `<g${p.actor("princess", [(gx + 5) * c.u, (gyy + 6) * c.u])}>${out(c, girl, gx, gyy)}</g>`;
  }
  if (part === "night" || late) s += cloth(c, win.x + win.w - 3, sill, ground(win.x + win.w - 3));
  // The torch and the lantern, lit from golden hour.
  if (lamps) s += frames(c, [0, 1, 2].map((k) => flame(k, true)), tx - 2, ty - 6, 0.6, 0.1, false);
  s += hangingLantern(c, door.x + 3, dtop - 2, lamps, W, PH);
  // Life about the tower.
  if (part === "morning") {
    // A bird on the flower box, pecking.
    const bird = [0, 1].map((f) => {
      const b = new Pix(5, 4);
      b.rect(1, 1, 3, 2, "#5a4a3a").set(f ? 0 : 1, f ? 2 : 0, "#7a6450").set(f ? 0 : 0, f ? 3 : 1, "#e0a040").set(4, 1, "#3a2e26").set(2, 3, "#e0a040");
      return b;
    });
    s += frames(c, bird, win.x + win.w - 4, sill - 1, 1.6, 0.3);
    s += birds(c, 2, -10, 20, 160, 9);
  }
  if (part === "morning" || part === "afternoon") s += butterflies(c, [[20, gy - 12], [80, gy - 10]], 4);
  if (part === "golden" || part === "night") s += fireflies(c, 5, 4, W - 4, gy - 30, gy - 6, 8);
  if (part === "night") s += bats(c, [[86, 26], [40, 70]], 6);
  if (late) {
    // A crow on the sill, and a spider let down on its thread.
    s += out(c, crow(), win.x + win.w - 9, sill - 8);
    const spider = new Pix(3, 18);
    for (let y = 0; y < 15; y++) spider.set(1, y, LINEN[1]!);
    spider.rect(0, 15, 3, 2, "#0c0a10").set(1, 17, "#0c0a10");
    // Beside the window, clear of the clock's words (a thread among them reads as a caret).
    s += nudge(c, out(c, spider, win.x + win.w + 6, win.y - 6), 3.4, 0, 0, 2);
  }
  burning.forEach((i, k) => (s += fire(c, shrubs[i]!.x, ground(shrubs[i]!.x) - shrubs[i]!.h + 4, k === 1, 11 + k, W, PH)));
  s += flames(c);
  return s;
}

/** The mould's streaks running down the wall from the eaves and the sill. */
function mouldLayer(c: Ctx, w: number, h: number, win: { x: number; w: number }, sill: number): string {
  const m = new Pix(w, h);
  for (let x = 0; x < w; x++) {
    if ((x * 5) % 9 !== 0) continue;
    const len = 10 + (hash(x, 1) % 30);
    for (let y = 0; y < len; y++) if (threshold(x, y) < 0.7 - y / len) m.set(x, y, MOLD[2 + (y % 2)]!);
  }
  for (let x = win.x - 2; x < win.x + win.w + 2; x += 3) for (let y = sill + 3; y < sill + 3 + (hash(x, 2) % 14); y++) m.set(x, y, MOLD[2]!);
  return out(c, m);
}

/** The top of the sidebar: a stone lintel with banners and torches. */
export function medievalCrest(p: Paint): string {
  const c = ctx(p, 41);
  const W = 136;
  const H = 30;
  const { part } = c;
  const torches = [44, 92];
  if (part === "night") for (const x of torches) c.fires.push({ x, y: 9, r: 18 });
  const px = new Pix(W, H);
  // The lintel: a course of dressed stones.
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + (y > 3 ? 7 : 0)) / 14);
      const mortar = y === 3 || y === 6 || (x + (y > 3 ? 7 : 0)) % 14 === 13;
      px.set(x, y, ramp(STONE, 0.74 - y * 0.05 + ((hash(bx, y > 3 ? 1 : 0) % 5) - 2) * 0.04 - (mortar ? 0.22 : 0), x, y));
    }
  px.rect(0, 7, W, 1, STONE[0]!);
  // Torches in iron brackets.
  for (const x of torches) {
    px.rect(x - 1, 7, 3, 2, STEEL[1]!);
    px.rect(x, 9, 1, 7, WOOD[3]!).set(x, 9, WOOD[1]!);
    px.rect(x - 1, 8, 3, 1, STEEL[2]!);
  }
  if (part === "midnight") {
    // Cobwebs in the corners.
    for (let i = 0; i < 7; i++) px.set(2 + i, 8 + i, LINEN[2]!).set(2, 8 + i, i % 2 ? LINEN[1]! : LINEN[2]!).set(2 + i, 8, LINEN[2]!);
  }
  lightUp(c, px);
  let s = px.svg(0, 0, c.u);
  // Banners: blue, a gold tower on each, tails moving in the draught.
  for (const [i, bx] of [12, 112].entries()) {
    const pics = [0, 1].map((f) => {
      const b = new Pix(W, H);
      const torn = part === "midnight" && i === 1;
      b.poly(
        [
          [bx, 7],
          [bx + 12, 7],
          [bx + 12 + f * 0.5, torn ? 18 : 25],
          [bx + 6 + f * 0.6, torn ? 15 : 21],
          [bx + f * 0.5, 25],
        ],
        (x) => BLUE[x < bx + 2 ? 4 : x < bx + 9 ? 3 : 2]!,
      );
      b.rect(bx, 7, 12, 1, GOLD[3]!);
      // A little gold tower.
      b.rect(bx + 5, 11, 3, 6, GOLD[3]!).rect(bx + 4, 10, 1, 1, GOLD[4]!).rect(bx + 6, 10, 1, 1, GOLD[4]!).rect(bx + 8, 10, 1, 1, GOLD[3]!);
      b.set(bx + 6, 14, BLUE[1]!);
      if (torn) for (let y = 12; y < 18; y++) if ((y + bx) % 3 === 0) b.set(bx + 9, y, null);
      return b;
    });
    s += frames(c, pics, 0, 0, 1.6, i * 0.4);
  }
  // Torch flames at night.
  if (part === "night")
    torches.forEach((x, i) => {
      s += frames(c, [0, 1, 2].map((k) => flame((k + i) % 3, true)), x - 2, 3, 0.6, i * 0.2, false);
    });
  else if (part === "midnight" && c.animated) {
    const wisp = new Pix(2, 3).set(0, 0, SMOKE[3]!).set(1, 1, SMOKE[2]!).set(0, 2, SMOKE[2]!);
    s += drift(c, out(c, wisp, torches[0]! - 1, 6), 4, -16, 4, 0, "smoke");
  }
  // Ivy trailing from the stones.
  if (part !== "midnight") {
    const ivy = new Pix(W, H);
    for (const [x, len] of [
      [30, 9],
      [64, 6],
      [78, 11],
      [128, 7],
    ] as const)
      for (let y = 7; y < 7 + len; y++) {
        const ix = x + (y % 4 === 0 ? 1 : 0);
        ivy.set(ix, y, LEAF[2]!);
        if (y % 2) ivy.set(ix + (y % 4 === 1 ? 1 : -1), y, LEAF[4]!).set(ix + (y % 4 === 1 ? 1 : -1), y - 1, LEAF[5]!);
      }
    s += nudge(c, out(c, ivy), 2.8, 0.6);
  }
  return s;
}

/** On top of a dialog: the dragon asleep, a candle at night, a crow on the knight's helm in the small hours. */
export function medievalPerch(p: Paint): string {
  const c = ctx(p, 51);
  const W = 60;
  const H = 22;
  const { part } = c;
  let s = "";
  if (awake(part)) {
    const d = dragonAsleep(part !== "morning");
    const x = Math.round(W / 2 - d.w / 2);
    s += `<g${p.actor("whelp", [(x + d.w / 2) * c.u, (H - d.h / 2) * c.u])}>${out(c, d, x, H - d.h)}</g>`;
    if (c.animated)
      for (let i = 0; i < 3; i++) s += drift(c, out(c, glyph(ZED, LINEN[3]!), x + 4, H - d.h - 2), (6 + i * 2) * c.u, -(10 + i * 3) * c.u, 3.6, i * 1.2, "zzz");
  } else if (part === "night") {
    c.fires.push({ x: W / 2, y: H - 12, r: 16 });
    const holder = new Pix(W, H);
    holder.ellipse(W / 2, H - 1.5, 6, 1.6, rows(STEEL, H - 3, [5, 4, 3]));
    holder.rect(W / 2 - 1, H - 10, 3, 8, cols(LINEN, W / 2 - 1, [4, 3, 2]));
    holder.set(W / 2 - 2, H - 6, LINEN[3]!).set(W / 2 - 2, H - 5, LINEN[3]!);
    s += out(c, holder);
    s += frames(c, [0, 1, 2].map((k) => flame(k, true)), W / 2 - 2, H - 17, 0.6, 0, false);
  } else {
    // The knight's helm, fallen in the grass, and a crow on it.
    const helm = new Pix(W, H);
    helm.rect(24, 10, 10, 11, cols(STEEL, 24, [3, 5, 6, 5, 4, 4, 3, 3, 2, 1]));
    helm.rect(25, 9, 8, 1, STEEL[4]!);
    helm.rect(24, 13, 6, 1, VOID);
    helm.rect(26, 14, 1, 5, GOLD[2]!);
    helm.taper(
      [
        [34, 12],
        [39, 16],
        [42, 21],
      ],
      2.4,
      1.2,
      LINEN[2]!,
    );
    helm.outline(INK);
    s += out(c, helm) + out(c, crow(), 24, 1);
  }
  return s;
}

/** Across the top of the window: a line of pennants (cut and fallen in the small hours). */
export function medievalOverhead(p: Paint, width: number): string {
  const c = ctx(p, 61);
  const OW = Math.round(width / c.u);
  const OH = 48;
  const { part } = c;
  // The line hangs in swags between posts, stopping short of the sun's corner.
  const end = Math.max(60, OW - 70);
  const spans = Math.max(1, Math.round(end / 110));
  const posts = Array.from({ length: spans + 1 }, (_, i) => Math.round((i * end) / spans));
  const sag = (x: number) => {
    let i = 0;
    while (i < posts.length - 2 && x > posts[i + 1]!) i++;
    const a = posts[i]!;
    const b = posts[i + 1] ?? end;
    const t = (x - a) / Math.max(1, b - a);
    return 3 + Math.round(Math.sin(t * Math.PI) * 9);
  };
  const cut = part === "midnight" ? Math.round(posts[1] ?? end / 2) + 18 : -1;
  const lanterns = part === "night" ? posts.slice(0, -1).map((a, i) => Math.round((a + (posts[i + 1] ?? end)) / 2)) : [];
  for (const x of lanterns) c.fires.push({ x, y: sag(x) + 8, r: 16 });
  const rope = new Pix(OW, OH);
  for (let x = 0; x < end; x++) {
    if (cut > 0 && x > cut && x < cut + 26) continue;
    rope.set(x, sag(x), WOOD[2]!);
  }
  if (cut > 0) {
    // The cut ends hang down.
    for (let y = 0; y < 9; y++) rope.set(cut + 1 - Math.round(y / 4), sag(cut) + y, WOOD[2]!).set(cut + 25 + Math.round(y / 4), sag(cut + 25) + y, WOOD[2]!);
  }
  let s = out(c, rope);
  const colors = [BLUE[3]!, GOLD[3]!, "#b8323a", LINEN[3]!];
  const groups = [0, 1].map(() => [new Pix(OW, OH), new Pix(OW, OH)]);
  let k = 0;
  for (let x = 4; x < end - 4; x += 9, k++) {
    if (cut > 0 && x > cut - 4 && x < cut + 28) continue;
    const y = sag(x + 3) + 1;
    const col = colors[k % colors.length]!;
    const torn = part === "midnight" && k % 3 === 1;
    for (const [f, pic] of groups[k % 2]!.entries()) {
      const tip = f && !torn ? 1 : 0;
      pic.poly(
        [
          [x, y],
          [x + 7, y],
          [x + 3.5 + tip, y + (torn ? 4 : 8)],
        ],
        (px) => (px < x + 3 ? col : toHex(mix(hex(col), hex("#000000"), 0.22))),
      );
    }
  }
  groups.forEach((pair, i) => (s += frames(c, pair, 0, 0, 1.6, i * 0.8)));
  // Lanterns in the swags at night.
  for (const x of lanterns) {
    const l = new Pix(5, 8);
    l.rect(2, 0, 1, 2, STEEL[1]!).rect(0, 2, 5, 1, STEEL[2]!).rect(0, 3, 5, 4, STEEL[1]!).rect(1, 3, 3, 4, FIRE[3]!).set(2, 4, FIRE[5]!).rect(0, 7, 5, 1, STEEL[2]!);
    s += glow(c, l, x - 2, sag(x) + 1);
  }
  if (part === "morning") s += birds(c, 3, 10, 16, Math.min(260, OW), 63);
  return s;
}

/** Far behind the glass: hills, a castle, woods; fires on the hills at night, all grey in the small hours. */
export function medievalBackdrop(p: Paint): string {
  const c = ctx(p, 71, 4);
  const BW = 300;
  const BH = 200;
  const { part } = c;
  const sky = p.look.sky.map(hex);
  const night: Rgb = hex("#07060c");
  const tone = (k: number) => toHex(mix(sky[2]!, night, k));
  const far = tone(0.42);
  const mid = tone(0.62);
  const wood = tone(0.78);
  const near = tone(0.88);
  const px = new Pix(BW, BH);
  for (let x = 0; x < BW; x++) {
    const ridge = 118 + Math.round(Math.abs(Math.sin(x * 0.031)) * -16 + Math.sin(x * 0.11) * 3 + Math.sin(x * 0.3) * 1);
    for (let y = ridge; y < BH; y++) px.set(x, y, y === ridge ? tone(0.32) : far);
    const hill = 150 + Math.round(Math.sin(x * 0.018 + 1) * 8 + Math.sin(x * 0.05) * 3);
    for (let y = hill; y < BH; y++) px.set(x, y, mid);
  }
  // A castle on the hill to the right.
  const cx = 214;
  const cy = 150 + Math.round(Math.sin(cx * 0.018 + 1) * 8 + Math.sin(cx * 0.05) * 3);
  const keep = (x: number, w: number, h: number) => {
    px.rect(x, cy - h, w, h + 2, mid);
    for (let i = 0; i < w; i += 2) px.set(x + i, cy - h - 1, mid);
  };
  keep(cx - 16, 6, 18);
  keep(cx - 10, 20, 10);
  keep(cx, 7, 26);
  keep(cx + 10, 6, 16);
  px.rect(cx + 3, cy - 32, 1, 6, mid);
  for (let x = 0; x < BW; x++) {
    const trees = 168 + Math.round(Math.sin(x * 0.07) * 2);
    const bump = hash(Math.floor(x / 5), 1) % 4;
    for (let y = trees - bump; y < BH; y++) px.set(x, y, wood);
    for (let y = 184 + Math.round(Math.sin(x * 0.04) * 2); y < BH; y++) px.set(x, y, near);
  }
  // The small hours take the colour out, but not the dark.
  if (part === "midnight") {
    const grey = new Map<string, string>();
    px.map((col) => {
      let out = grey.get(col);
      if (!out) {
        const [r, g, b] = hex(col);
        const v = 0.299 * r + 0.587 * g + 0.114 * b;
        grey.set(col, (out = toHex([v * 0.96, v * 0.97, v * 1.04])));
      }
      return out;
    });
  }
  let s = px.svg(0, 0, c.u);
  if (part === "night") {
    // Windows lit in the castle, and fires on the hills.
    const lit = new Pix(BW, BH);
    for (const [x, y] of [
      [cx + 3, cy - 20],
      [cx - 13, cy - 12],
      [cx + 12, cy - 10],
      [cx - 4, cy - 6],
    ] as const)
      lit.set(x, y, FIRE[4]!);
    for (const x of [60, 132, 268]) {
      const y = 150 + Math.round(Math.sin(x * 0.018 + 1) * 8 + Math.sin(x * 0.05) * 3);
      lit.ellipse(x, y, 7, 3, (gx, gy) => (threshold(gx, gy) < 0.3 ? "#5a2410" : null));
      lit.rect(x - 1, y - 2, 3, 2, FIRE[3]!).set(x, y - 3, FIRE[4]!);
    }
    s += glow(c, lit);
  }
  return s;
}

/** Where the flying dragon's chest sits in its drawing (units), for the flight over the page. */
export const MEDIEVAL_FLYER = { width: 120, height: 64, x: 50, y: 36 } as const;

/** The grown dragon in flight, facing right: wings beating in two frames, fire ready at its mouth. */
export function medievalFlyer(p: Paint): string {
  const c = ctx(p, 81);
  const W = 60;
  const H = 32;
  const wings = [0, 1].map((f) => {
    const w = new Pix(W, H);
    if (f === 0)
      w.poly(
        [
          [22, 14],
          [14, 1],
          [30, 6],
          [36, 1],
          [34, 14],
        ],
        (x, y) => WING[x + y < 30 ? 3 : 2]!,
      );
    else
      w.poly(
        [
          [22, 15],
          [14, 28],
          [26, 24],
          [32, 30],
          [34, 16],
        ],
        (_x, y) => WING[y > 24 ? 1 : 2]!,
      );
    w.outline(DRAGON_INK);
    return w;
  });
  const body = new Pix(W, H);
  body.taper(
    [
      [2, 20],
      [10, 18],
      [18, 17],
    ],
    1.6,
    4,
    SCALE[2]!,
  );
  body.poly(
    [
      [0, 18],
      [3, 20],
      [0, 22],
    ],
    SCALE[3]!,
  );
  body.ellipse(26, 17, 9, 4.6, shade(SCALE, 17, 12.4, 18, 9.2, 0.3, 0.05));
  body.ellipse(27, 19.4, 6, 2, (_x, y) => BELLY[y % 2 ? 2 : 3]!);
  body.taper(
    [
      [33, 15],
      [39, 12],
      [43, 12],
    ],
    5,
    4,
    shade(SCALE, 33, 9, 11, 8, 0.3, 0.06),
  );
  body.ellipse(46, 12.5, 4.2, 3.2, shade(SCALE, 42, 9.3, 8.4, 6.4, 0.3, 0.08));
  body.ellipse(50, 13.4, 3, 1.8, SCALE[3]!);
  body.rect(24, 21, 3, 3, SCALE[1]!).rect(30, 21, 3, 3, SCALE[1]!);
  body.outline(DRAGON_INK);
  body.set(46, 11, VOID).set(47, 11, "#ffe7a0");
  body.taper(
    [
      [44, 9.5],
      [41, 7.5],
      [38.5, 7],
    ],
    1.6,
    1,
    BONE[3]!,
  );
  const breath = new Pix(W, H);
  for (let x = 53; x < W; x++) {
    const spread = (x - 52) * 0.45;
    for (let y = Math.round(13.5 - spread); y <= Math.round(13.5 + spread); y++) {
      const k = Math.abs(y - 13.5) / Math.max(1, spread);
      breath.set(x, y, FIRE[k < 0.3 ? 5 : k < 0.6 ? 4 : k < 0.85 ? 3 : 2]!);
    }
  }
  let s = frames(c, wings, 0, 0, 0.6);
  s += out(c, body);
  s += `<g class="kd-fire" opacity="0">${glow(c, breath)}</g>`;
  return s;
}

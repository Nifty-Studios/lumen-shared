// The Cyberpunk theme's view through the page: the city at its biggest, after dark the way the
// user asked for it ("make it similar to the pic"): a skyline that climbs from low streets by the
// water through the middle city's towers to landmarks standing out of the haze, thin neon on the
// towers, traffic in lanes of light, great LED screens (faces in LED pixels: a woman with a blue
// bob, a robot, a fox mask), a tower stacked with round sign drums under its ring of light, and
// the waterfront with the city in the water.
//
// It is drawn smooth (vector), unlike the rest of the theme, because it is the far side of the
// glass; only the screens' pictures are pixels, as LED screens are. Everything written on them
// is made-up letters (`lettering`), and nothing is anyone's brand, landmark or character.
//
// Every building is one of a few designs (`build`: slab, stepped, round, twin, eaves, block,
// dome) in the hour's materials (`MATS`), its side face in one-point perspective toward the
// middle of the words, lit or shaded by the sun (`SUN`). Each is drawn on its own stream of
// chance (`own`), so what the hour adds (lights after dark) never moves the skyline.
//
// It lies behind the words. The text column (`words`) gets the quiet part of the city: landmarks
// far off in the haze and lower towers, which the page's tint darkens further (Scene.css). The
// screens, the stacked tower and the traffic keep to either side of it. Only the beacons blink,
// and they are drawn last, so lifting them (sprites.ts) lifts nothing else.

import { hex, mix, toHex } from "../ambient/color";
import { lettering } from "./cyberpunk";
import { dayPart, lin, n, n3, pattern, radial, rng, type DayPart, type Paint } from "./kit";
import { Pix, ramp } from "./pixel";

const tint = (a: string, b: string, t: number) => toHex(mix(hex(a), hex(b), t));

/** The city's colours for each part of the day. */
interface Mood {
  /** The city's light on the haze, rising from the waterfront. */
  glow: string;
  glowA: number;
  /** The signs' colour on the haze, round the bright side of the page. */
  bloom: string;
  bloomA: number;
  /** Tower bodies, back to front, and the light catching their edges. */
  far: string;
  mid: string;
  near: string;
  edge: string;
  /** Lit windows' colours, and how many are lit (0..1). */
  win: readonly string[];
  lit: number;
  /** Neon, and the screens' brightness (0..1). */
  neon: number;
  screens: number;
  /** Daylight on the glass: windows read dark, the sky shows in the towers. */
  day: boolean;
}

const MOODS: Record<DayPart, Mood> = {
  morning: { glow: "#e8a8bc", glowA: 0.55, bloom: "#b070d0", bloomA: 0.18, far: "#ab9cb8", mid: "#7a6c90", near: "#463c56", edge: "#fbd8e6", win: ["#ffe0b8", "#fff0d8"], lit: 0.1, neon: 0.3, screens: 0.72, day: true },
  afternoon: { glow: "#c0d0e6", glowA: 0.5, bloom: "#8aa0d0", bloomA: 0.12, far: "#a8b6ca", mid: "#76859e", near: "#44506a", edge: "#f4f8ff", win: ["#fff4dc"], lit: 0.04, neon: 0.25, screens: 0.62, day: true },
  golden: { glow: "#f47c44", glowA: 0.6, bloom: "#ff3f8a", bloomA: 0.24, far: "#5e3646", mid: "#38212f", near: "#1b1019", edge: "#ffa064", win: ["#ffd08a", "#ffe2b0", "#ffb86a"], lit: 0.55, neon: 0.85, screens: 0.95, day: false },
  night: { glow: "#1478a0", glowA: 0.72, bloom: "#c4288e", bloomA: 0.3, far: "#12233a", mid: "#0a1424", near: "#050910", edge: "#3478b0", win: ["#ffd6a0", "#f2f6ff", "#9fdcff", "#5ee8ff", "#ffe8c0"], lit: 1, neon: 1, screens: 1, day: false },
  midnight: { glow: "#2a3a5c", glowA: 0.4, bloom: "#5a2a78", bloomA: 0.15, far: "#12161f", mid: "#0c1018", near: "#05070c", edge: "#2a3a52", win: ["#c8b48a", "#9ab4c8"], lit: 0.32, neon: 0.55, screens: 0.55, day: false },
};

const CYAN = "#2ee6f6";
const PINK = "#ff3fa0";
const VIOLET = "#9a6bff";
const AMBER = "#ffb347";
const MINT = "#5effc1";
const RED = "#ff4458";
const BLUE = "#3a8cff";
const NEON = [CYAN, PINK, VIOLET, AMBER, MINT, BLUE];

/** Where the daylight comes from (-1 the left, 1 the right, 0 none), its colour on the sides it lights, the shade on the others. */
const SUN: Record<DayPart, { side: -1 | 0 | 1; lit: string; litA: number; shade: string; shadeA: number }> = {
  morning: { side: -1, lit: "#ffd6bc", litA: 0.4, shade: "#4a3a70", shadeA: 0.32 },
  afternoon: { side: 1, lit: "#fff2dc", litA: 0.34, shade: "#2c3c60", shadeA: 0.3 },
  golden: { side: 1, lit: "#ff9a52", litA: 0.55, shade: "#2a1238", shadeA: 0.4 },
  night: { side: 0, lit: "#5ad8ff", litA: 0.1, shade: "#000000", shadeA: 0.42 },
  midnight: { side: 0, lit: "#8aa0c0", litA: 0.06, shade: "#000000", shadeA: 0.42 },
};

/** What the city is built of, in each hour's light (before the haze of distance). */
const MATS: Record<DayPart, readonly string[]> = {
  morning: ["#cdb4c6", "#dcc2b6", "#b6a4c8", "#e6d6cc", "#a6b0cc", "#d2a2a6", "#9cb4c6"],
  afternoon: ["#dccdb6", "#cd8e74", "#efe6d4", "#8cb6ac", "#80a2ca", "#cca6b6", "#a8b2c6", "#c8b48e"],
  golden: ["#6e3e50", "#7e4642", "#5a3458", "#82584e", "#4c3254", "#704c62"],
  night: ["#1f2e52", "#2c2254", "#153a4c", "#32244e", "#1c2844", "#1a324c", "#28325c"],
  midnight: ["#171d2c", "#1d1a2c", "#13242e", "#201d2a"],
};

// ---- windows: tiles of lit (or, by day, dark) windows ------------------------------------------

type Facade = "dots" | "floors" | "office" | "slits";
const FACADES: Record<Facade, { cw: number; ch: number; ww: number; wh: number; cols: number; rows: number }> = {
  dots: { cw: 4, ch: 5, ww: 2, wh: 2.6, cols: 10, rows: 16 },
  floors: { cw: 9, ch: 5, ww: 7.6, wh: 1.6, cols: 6, rows: 20 },
  office: { cw: 7, ch: 8, ww: 5, wh: 5.2, cols: 8, rows: 12 },
  slits: { cw: 5, ch: 14, ww: 1.4, wh: 12, cols: 12, rows: 6 },
};

/** A tile of windows: some floors all lit, some all dark, the rest scattered (`fill` lit). */
function windowTile(r: () => number, kind: Facade, colors: readonly string[], fill: number): string {
  const t = FACADES[kind];
  let body = "";
  for (let y = 0; y < t.rows; y++) {
    const floor = r();
    const p = floor < 0.12 ? 0.94 : floor < 0.3 ? 0.04 : fill;
    for (let x = 0; x < t.cols; x++) {
      if (r() >= p) continue;
      const c = colors[Math.floor(r() * colors.length)]!;
      body += `<rect x="${n(x * t.cw + (t.cw - t.ww) / 2)}" y="${n(y * t.ch + (t.ch - t.wh) / 2)}" width="${n(t.ww)}" height="${n(t.wh)}" fill="${c}" opacity="${n3(0.4 + r() * 0.6)}"/>`;
    }
  }
  return pattern(t.cols * t.cw, t.rows * t.ch, body);
}

// ---- the screens' pictures, in LED pixels ---------------------------------------------------

const HAIR_B = ["#0a1038", "#13208a", "#1d40d8", "#2a7cff", "#56d8ff"];
const SKIN_P = ["#8a4a66", "#c27488", "#e6a2a2", "#ffcbbe", "#ffe6dc"];
const SUIT = ["#12061e", "#22103c", "#3a1a64", "#5a2a92"];
const CHROME = ["#1c2230", "#3a4458", "#6a7690", "#a8b4cc", "#e4ecf8"];
const PORCELAIN = ["#8a8090", "#c8c0cc", "#ece6ee", "#ffffff"];

/** A woman with a blue bob and glowing magenta eyes, circuits down one cheek. 32 x 44. */
export function bobPortrait(): Pix {
  const g = new Pix(32, 44);
  // Her shoulders, in a high collar lined with pink neon.
  g.poly(
    [
      [0, 44],
      [2, 37],
      [8, 33],
      [24, 33],
      [30, 37],
      [32, 44],
    ],
    (x, y) => ramp(SUIT, 0.8 - (y - 33) / 22 - Math.abs(x - 16) / 40, x, y),
  );
  g.rect(13, 26, 6, 9, (x) => (x < 15 ? SKIN_P[3]! : SKIN_P[2]!));
  g.rect(13, 26, 6, 2, SKIN_P[1]!);
  g.poly(
    [
      [12, 33],
      [20, 33],
      [16, 39],
    ],
    (x) => (x < 16 ? SKIN_P[3]! : SKIN_P[2]!),
  );
  g.line(8, 33, 13, 40, 1, PINK).line(24, 33, 19, 40, 1, PINK);
  g.rect(13, 31, 6, 1, "#1a0820").set(16, 31, MINT);
  // Her hair behind, the face, the locks either side of it, the fringe.
  g.ellipse(16, 17, 12.4, 14.6, (x, y) => ramp(HAIR_B, 0.85 - (y - 3) / 36 - (x - 4) / 70, x, y));
  const skin = (x: number, y: number) => (x < 12 && y < 24 ? SKIN_P[4]! : x > 19 || y > 25 ? SKIN_P[2]! : SKIN_P[3]!);
  g.ellipse(16, 18.5, 6.8, 8.2, skin);
  g.poly(
    [
      [9.6, 19],
      [22.4, 19],
      [20.5, 24.5],
      [17.6, 27.6],
      [14.4, 27.6],
      [11.5, 24.5],
    ],
    skin,
  );
  g.poly(
    [
      [7, 9],
      [11, 9],
      [10.6, 20],
      [9.6, 27],
      [6.4, 28],
      [5.8, 20],
    ],
    (x, y) => ramp(HAIR_B, 0.72 - (y - 9) / 30, x, y),
  );
  g.poly(
    [
      [25, 9],
      [21, 9],
      [21.4, 20],
      [22.4, 27],
      [25.6, 28],
      [26.2, 20],
    ],
    (x, y) => ramp(HAIR_B, 0.5 - (y - 9) / 30, x, y),
  );
  g.poly(
    [
      [8, 5],
      [24, 5],
      [23.5, 11],
      [22, 12],
      [20.5, 10.5],
      [19, 13],
      [17, 11],
      [15, 13.2],
      [13, 11],
      [11.5, 13],
      [9.5, 11.5],
      [8.5, 12],
    ],
    (x, y) => ramp(HAIR_B, 0.96 - (y - 5) / 14 - (x - 8) / 50, x, y),
  );
  for (const [x, y] of [
    [11, 5],
    [12, 5],
    [13, 4],
    [14, 4],
    [15, 4],
    [12, 6],
    [10, 7],
  ] as const)
    g.set(x, y, HAIR_B[4]!);
  // Brows, lashes, eyes (white, a glowing iris, a light in each).
  g.rect(11, 14, 3, 1, "#2a0a26").rect(18, 14, 3, 1, "#2a0a26");
  for (const ex of [11, 18]) {
    g.rect(ex - 1, 15, 5, 1, "#1a0618");
    g.rect(ex, 16, 3, 2, "#fff4f4");
    g.rect(ex + 1, 16, 1, 2, "#ff2f9a").set(ex + 1, 16, "#ffb0e0");
  }
  // Nose, a blush, her lips, and the circuits on her cheek.
  g.set(16, 20, SKIN_P[2]!).set(16, 21, SKIN_P[1]!).set(15, 22, SKIN_P[1]!);
  g.rect(11, 20, 2, 1, "#ff8fae");
  g.rect(15, 24, 3, 1, "#b8104c").rect(14, 25, 5, 1, "#ff3a74").set(15, 25, "#ff8aa8");
  for (const [x, y] of [
    [20, 19],
    [20, 20],
    [19, 21],
    [19, 22],
    [20, 23],
  ] as const)
    g.set(x, y, MINT);
  g.rect(5, 23, 1, 3, "#ffcc4a").set(6, 26, "#ffcc4a");
  return g.outline("#12061c");
}

/** A chrome robot with a visor of light. 28 x 30. */
export function robotPortrait(): Pix {
  const g = new Pix(28, 30);
  g.poly(
    [
      [1, 30],
      [4, 24],
      [10, 22],
      [18, 22],
      [24, 24],
      [27, 30],
    ],
    (x, y) => ramp(CHROME, 0.62 - (y - 22) / 12 - (x - 1) / 50, x, y),
  );
  g.rect(11, 19, 6, 4, CHROME[1]!).rect(11, 20, 6, 1, CHROME[0]!);
  g.ellipse(14, 11, 10.5, 10, (x, y) => ramp(CHROME, 0.98 - (y - 1) / 26 - (x - 3) / 30, x, y));
  g.rect(2, 9, 3, 6, CHROME[1]!).rect(23, 9, 3, 6, CHROME[0]!).set(3, 11, AMBER).set(24, 11, AMBER);
  g.rect(6, 9, 16, 5, "#06121c");
  g.rect(7, 10, 14, 3, (x) => (x % 2 ? CYAN : "#9cf6ff"));
  g.rect(9, 11, 2, 1, "#ffffff").rect(17, 11, 2, 1, "#ffffff");
  for (const y of [16, 18]) g.rect(10, y, 8, 1, CHROME[1]!);
  g.rect(14, 0, 1, 2, CHROME[3]!).set(14, 0, RED);
  g.rect(7, 4, 3, 1, CHROME[4]!).set(6, 5, CHROME[4]!);
  return g.outline("#081018");
}

/** A white fox mask with red markings and a gold jewel. 26 x 28. */
export function foxMask(): Pix {
  const g = new Pix(26, 28);
  g.poly(
    [
      [2, 0],
      [10, 7],
      [3, 11],
    ],
    (x, y) => ramp(PORCELAIN, 0.85 - y / 20, x, y),
  );
  g.poly(
    [
      [24, 0],
      [16, 7],
      [23, 11],
    ],
    (x, y) => ramp(PORCELAIN, 0.7 - y / 20, x, y),
  );
  g.poly(
    [
      [4, 3],
      [8, 7],
      [4, 9],
    ],
    "#e8283c",
  );
  g.poly(
    [
      [22, 3],
      [18, 7],
      [22, 9],
    ],
    "#c81c30",
  );
  g.poly(
    [
      [3, 8],
      [23, 8],
      [23, 15],
      [15, 27],
      [11, 27],
      [3, 15],
    ],
    (x, y) => ramp(PORCELAIN, 0.98 - (y - 8) / 30 - Math.abs(x - 13) / 40, x, y),
  );
  g.line(5, 12, 10, 10, 1, "#e8283c").line(21, 12, 16, 10, 1, "#e8283c");
  g.rect(12, 9, 2, 2, "#ffc84a");
  g.line(5, 16, 9, 18, 1, "#e8283c").line(21, 16, 17, 18, 1, "#e8283c");
  g.line(7, 13, 10, 14, 1, "#140a10").line(19, 13, 16, 14, 1, "#140a10");
  g.rect(12, 24, 2, 1, "#140a10");
  g.line(10, 21, 13, 23, 1, "#e8283c").line(16, 21, 13, 23, 1, "#e8283c");
  return g.outline("#140a10");
}

/** Made-up letters in `color`, as pixels (`lettering` draws them white). */
function letters(indices: readonly number[], color: string, vertical = false): Pix {
  const l = lettering(indices, vertical);
  return l.map(() => color);
}

/**
 * An LED screen at (x, y), `u` units to a pixel: its own glow on the haze, a backing in two
 * colours, the picture, and the grid between the LEDs. x and y should sit on the LED grid.
 */
function led(pic: Pix, x: number, y: number, u: number, back: readonly [string, string], glowColor: string): string {
  const w = pic.w * u;
  const h = pic.h * u;
  let s = `<rect x="${n(x - w * 0.4)}" y="${n(y - h * 0.25)}" width="${n(w * 1.8)}" height="${n(h * 1.5)}" fill="${radial(x + w / 2, y + h / 2, Math.max(w, h) * 0.9, [
    [0, glowColor, 0.32],
    [1, glowColor, 0],
  ])}"/>`;
  s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(x, y, x + w * 0.4, y + h, [
    [0, back[0], 1],
    [1, back[1], 1],
  ])}"/>`;
  s += pic.svg(x, y, u);
  const cell = `<rect y="${n(u - 0.7)}" width="${n(u)}" height="0.7" fill="#000" opacity="0.45"/><rect x="${n(u - 0.7)}" width="0.7" height="${n(u)}" fill="#000" opacity="0.25"/>`;
  s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${pattern(u, u, cell, x, y)}"/>`;
  return s;
}

// ---- the city ---------------------------------------------------------------------------------

/** Where a building stands: its left edge, width, the top of its front; behind the words or not. */
interface Plot {
  x: number;
  w: number;
  top: number;
  quiet: boolean;
}

type Kind = "slab" | "stepped" | "round" | "twin" | "eaves" | "dome" | "block";

/** A building's colours: its body, its front's top and foot, its side in the sun or in shade. */
interface Coat {
  body: string;
  top: string;
  foot: string;
  lit: string;
  dim: string;
}

/** Light the water gives back: a column of colour at x. */
interface Shine {
  x: number;
  w: number;
  color: string;
  k: number;
}

/**
 * The view through the page, `width` x `height` units (a unit to a pixel), with the page's rail
 * `rail` units wide at the right (0 without one) and the text column across `words` (from, to);
 * without `words`, where the desktop's page puts its column.
 */
export function cyberpunkView(p: Paint, width: number, height: number, rail: number, words?: readonly [number, number]): string {
  const part = dayPart(p.look);
  const k = MOODS[part];
  const W = width;
  const H = height;
  let r = rng(4040 + Math.round(W / 97) * 7 + Math.round(H / 89));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  /**
   * Draws one thing on its own stream of chance, seeded from the city's: what the hour adds to it
   * (its lights, after dark) never moves what comes after, so the skyline stands still all day.
   */
  const own = <T,>(f: () => T): T => {
    const city = r;
    r = rng(Math.floor(city() * 2147483647));
    const made = f();
    r = city;
    return made;
  };
  const on = !k.day; // signs lit from golden hour
  const late = part === "midnight";
  const snow = p.look.snow;
  const light = p.light;

  // The page's text column: the desktop's column (760 wide with 64 of padding each side) sits
  // in the middle of what the rail leaves, and the view is 20 wider than the page.
  const margin = Math.max(0, (W - 20 - 760 - rail) / 2);
  const [wa, wb] = words ?? [20 + margin + 64, 20 + margin + Math.min(760, W - 20) - 64];
  const railX = rail ? W - 12 - rail : W;
  // The stacked tower stands over the noodle stall (the middle of the rail's stall).
  const tx = rail ? railX + rail * 0.47 : Math.min(W - 70, Math.max(wb + 90, W * 0.86));
  const base = H - 62; // the waterfront, behind the street along the bottom of the page
  const side = (x0: number, x1: number) => x1 < wa - 6 || x0 > wb + 6; // clear of the words

  const shine: Shine[] = [];
  const beacons: [number, number][] = [];
  let s = "";
  let lights = "";
  /** Puts the neon gathered for a layer in, before the next layer covers it. */
  const flush = () => {
    if (lights) s += `<g${light}>${lights}</g>`;
    lights = "";
  };

  // ---- the haze, and the city's glow on it ----
  s += `<rect x="0" y="${n(H * 0.08)}" width="${n(W)}" height="${n(base - H * 0.08)}" fill="${lin(0, H * 0.08, 0, base, [
    [0, k.glow, 0],
    [0.55, k.glow, k.glowA * 0.45],
    [1, k.glow, k.glowA],
  ])}"/>`;
  const bloomX = Math.max(wb + 40, (wb + W) / 2);
  s += `<rect x="0" y="0" width="${n(W)}" height="${n(base)}" fill="${radial(bloomX, H * 0.5, Math.max(W - wb, 300) * 1.1, [
    [0, k.bloom, k.bloomA],
    [1, k.bloom, 0],
  ])}"/>`;

  // Window tiles for this hour.
  const dayWin = ["#22304a", "#2e3e5c", "#425c82"];
  const colors = k.day ? dayWin : k.win;
  const homes = k.day ? dayWin : ["#ffd6a0", "#ffc070", "#fff0c8", "#ffb0d0", "#ffe0b0"];
  const fill = k.day ? 0.72 : 0.5;
  // (On their own stream: by day more of them read dark, which takes a different count of chances.)
  const tiles = own(() => ({
    far: [windowTile(r, "dots", colors, fill * 0.8), windowTile(r, "dots", homes, fill * 0.7)],
    mid: [windowTile(r, "floors", colors, fill), windowTile(r, "dots", colors, fill), windowTile(r, "office", colors, fill * 0.9), windowTile(r, "slits", colors, fill), windowTile(r, "floors", colors, fill * 0.7)],
    low: [windowTile(r, "office", homes, k.day ? 0.7 : 0.55), windowTile(r, "floors", k.day ? dayWin : ["#ffd6a0", "#f2f6ff"], 0.5), windowTile(r, "dots", homes, k.day ? 0.6 : 0.5)],
  }));
  const litA = k.day ? 0.5 : Math.max(0.12, k.lit);
  // Balconies down a block's front: a rail catching the light, the shade under it.
  const balconies = pattern(8, 9, `<rect width="8" height="1.2" fill="#ffffff" opacity="0.3"/><rect y="1.2" width="8" height="2.6" fill="#000000" opacity="0.3"/>`);

  // ---- the buildings ------------------------------------------------------------------------
  // Back to front: great towers far off in the haze; the low city spread along the far shore
  // (higher up the picture: the land rises away from the water); the towers of the middle city;
  // the low streets in front of them. Each has its own shape and material, takes more of the haze
  // the farther off it is, and shows the side that faces the middle of the words, where the
  // street looks (one-point perspective). Behind the words the city keeps low and quiet; the tall
  // towers, the screens and the bright signs stand either side.
  const sun = SUN[part];
  const mats = MATS[part];
  const fogTo = k.day ? tint(k.glow, "#ffffff", 0.3) : k.glow; // what distance fades into
  let craned = false; // one crane in the city
  const eye = base - H * 0.08; // eye level, a little above the water
  const vx = (wa + wb) / 2; // where the street looks
  const shore = base - H * 0.15; // the far shore's streets
  const winA = (quiet: boolean) => litA * (quiet ? 0.5 : 0.75 + r() * 0.25);

  /** A building's coat: one of the hour's materials, mixed into the colour of its distance. */
  const coat = (layer: string, into: number): Coat => {
    const body = tint(pick(mats), layer, into);
    return {
      body,
      top: k.day ? tint(body, k.edge, 0.22) : tint(body, k.edge, 0.05),
      foot: k.day ? tint(body, "#000000", 0.1) : tint(body, k.glow, 0.3),
      lit: sun.side ? tint(body, sun.lit, sun.litA) : tint(body, k.edge, 0.12),
      dim: tint(body, sun.shade, sun.shadeA),
    };
  };
  /** A front, from `top` down to `foot`: lighter where the sky reaches it by day, lit from the streets below at night. */
  const front = (x: number, top: number, w: number, c: Coat, foot = base) =>
    `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(foot - top)}" fill="${lin(0, top, 0, foot, [
      [0, c.top, 1],
      [1, c.foot, 1],
    ])}"/>`;
  /** The side it shows, going back toward where the street looks; sunny if the sun is that way. */
  const flank = (x: number, w: number, top: number, c: Coat, depth: number) => {
    const ex = x + w / 2 < vx ? x + w : x;
    const toward = vx - ex;
    const sw = Math.max(-w * 0.32, Math.min(w * 0.32, toward * 0.055 * depth));
    if (Math.abs(sw) < 1.2) return "";
    const drop = (Math.abs(sw) * Math.max(0, eye - top)) / Math.max(140, Math.abs(toward));
    const sunny = sun.side !== 0 && Math.sign(sw) === sun.side;
    return `<path d="M${n(ex)} ${n(top)}L${n(ex + sw)} ${n(top + drop)}V${n(base)}H${n(ex)}Z" fill="${sunny ? c.lit : c.dim}"/>`;
  };
  /** Its edge toward the light, a line of it. */
  const edge = (x: number, w: number, top: number, foot = base) => {
    const ex = sun.side > 0 ? x + w - 1 : x;
    return `<rect x="${n(ex)}" y="${n(top)}" width="1" height="${n(foot - top)}" fill="${k.edge}" opacity="${k.day ? 0.55 : 0.35}"/>`;
  };
  const windows = (x: number, y: number, w: number, h: number, tile: string, a: number) =>
    w > 3 && h > 3 ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${tile}" opacity="${n3(a)}"/>` : "";
  /** Snow along a roof or a ledge. */
  const cap = (x: number, w: number, y: number) => (snow ? `<rect x="${n(x)}" y="${n(y - 1.6)}" width="${n(w)}" height="2.2" rx="1" fill="#eef2fa" opacity="0.85"/>` : "");
  /** A mast on a roof, with a red light at its tip. */
  const mast = (x: number, y: number, h: number, c: Coat) => {
    beacons.push([x, y - h]);
    return `<rect x="${n(x - 0.8)}" y="${n(y - h)}" width="1.6" height="${n(h)}" fill="${c.dim}"/><rect x="${n(x - 3)}" y="${n(y - h * 0.55)}" width="6" height="1" fill="${c.dim}"/>`;
  };
  /** A spire, `w` wide at its foot, with a red light at its tip. */
  const spire = (x: number, y: number, w: number, h: number, c: Coat) => {
    beacons.push([x, y - h]);
    return `<path d="M${n(x - w / 2)} ${n(y + 0.5)}L${n(x)} ${n(y - h)}L${n(x + w / 2)} ${n(y + 0.5)}Z" fill="${lin(x - w / 2, 0, x + w / 2, 0, [
      [0, sun.side < 0 ? c.lit : c.top, 1],
      [1, sun.side > 0 ? c.lit : c.dim, 1],
    ])}"/>`;
  };
  /** A cylinder's shading across it: lit on the sun's side, or by day's end the glow at its middle. */
  const roundness = (x: number, w: number, c: Coat) =>
    lin(x, 0, x + w, 0, sun.side < 0 ? [[0, c.lit, 1], [0.4, c.body, 1], [1, c.dim, 1]] : sun.side > 0 ? [[0, c.dim, 1], [0.6, c.body, 1], [1, c.lit, 1]] : [[0, c.dim, 1], [0.5, tint(c.body, k.edge, 0.14), 1], [1, c.dim, 1]]);
  /** A row of made-up letters `count` long, `u` units to a pixel: about 7.5u wide each. */
  const word = (count: number, color: string) => letters(Array.from({ length: Math.max(1, count) }, () => Math.floor(r() * 10)), color);

  /** What stands on a flat roof: water tanks on legs, a stair hut, aerials, a dish, air units. */
  function clutter(x: number, w: number, y: number, c: Coat, sc: number): string {
    let o = "";
    const things = Math.min(4, 1 + Math.floor(w / 22));
    for (let i = 0; i < things; i++) {
      const at = x + 2 * sc + ((w - 12 * sc) * (i + r() * 0.8)) / things;
      const roll = r();
      if (roll < 0.28) {
        const tw = 8 * sc;
        const th = 7 * sc;
        o += `<path d="M${n(at)} ${n(y - th - 3 * sc)}L${n(at + tw / 2)} ${n(y - th - 6 * sc)}L${n(at + tw)} ${n(y - th - 3 * sc)}V${n(y - 3 * sc)}H${n(at)}Z" fill="${c.dim}"/><path d="M${n(at + 1)} ${n(y - 3 * sc)}V${n(y)}M${n(at + tw - 1)} ${n(y - 3 * sc)}V${n(y)}" stroke="${c.dim}" stroke-width="${n(0.9 * sc)}"/>`;
      } else if (roll < 0.5) {
        const hw = (6 + r() * 8) * sc;
        o += `<rect x="${n(at)}" y="${n(y - 6 * sc)}" width="${n(hw)}" height="${n(6 * sc + 0.5)}" fill="${c.top}"/>`;
      } else if (roll < 0.7) {
        const ah = (10 + r() * 18) * sc;
        o += `<rect x="${n(at)}" y="${n(y - ah)}" width="${n(Math.max(0.6, 0.8 * sc))}" height="${n(ah)}" fill="${c.dim}"/>`;
        if (r() < 0.15) beacons.push([at + 0.4, y - ah]);
      } else if (roll < 0.82) {
        o += `<path d="M${n(at)} ${n(y - 7 * sc)}Q${n(at + 4 * sc)} ${n(y - 1 * sc)} ${n(at + 8 * sc)} ${n(y - 7 * sc)}Z" fill="${c.top}"/><rect x="${n(at + 3.6 * sc)}" y="${n(y - 4 * sc)}" width="${n(0.8 * sc)}" height="${n(4 * sc)}" fill="${c.dim}"/>`;
      } else o += `<rect x="${n(at)}" y="${n(y - 3.5 * sc)}" width="${n(5 * sc)}" height="${n(3.5 * sc + 0.5)}" fill="${c.dim}"/><rect x="${n(at + 6 * sc)}" y="${n(y - 3.5 * sc)}" width="${n(5 * sc)}" height="${n(3.5 * sc + 0.5)}" fill="${c.dim}"/>`;
    }
    return o;
  }

  /** A sign on legs on a roof: made-up letters, lit after dark. */
  function roofSign(x: number, w: number, y: number, c: Coat): string {
    const count = Math.max(2, Math.min(6, Math.floor((w * 0.86 - 6) / 10.5)));
    const sign = word(count, "#ffffff");
    const sw = sign.w * 1.4 + 8;
    const sh = sign.h * 1.4 + 6;
    const sx = x + (w - sw) / 2;
    const sy = y - sh - 6;
    const col = pick([PINK, CYAN, AMBER, MINT, RED]);
    let o = `<path d="M${n(sx + 4)} ${n(sy + sh)}V${n(y)}M${n(sx + sw - 4)} ${n(sy + sh)}V${n(y)}M${n(sx + 4)} ${n(y - 3)}H${n(sx + sw - 4)}" stroke="${c.dim}" stroke-width="1.2"/>`;
    if (on) {
      o += `<rect x="${n(sx)}" y="${n(sy)}" width="${n(sw)}" height="${n(sh)}" fill="#0c0614"/>`;
      lights += `<rect x="${n(sx - 5)}" y="${n(sy - 5)}" width="${n(sw + 10)}" height="${n(sh + 10)}" rx="4" fill="${col}" opacity="${n3(0.16 * k.neon)}"/>` + sign.map(() => col).svg(sx + 4, sy + 3, 1.4);
      shine.push({ x: sx + sw / 2, w: sw * 0.8, color: col, k: 0.6 });
    } else o += `<rect x="${n(sx)}" y="${n(sy)}" width="${n(sw)}" height="${n(sh)}" fill="${tint(col, c.body, 0.45)}"/>` + sign.map(() => tint(col, "#000000", 0.55)).svg(sx + 4, sy + 3, 1.4);
    return o;
  }

  /** A crane over an unfinished top: its lattice mast, the jib and its weight, the hook. */
  function crane(x: number, y: number, h: number, c: Coat, left: boolean): string {
    const lattice = pattern(4, 4, `<path d="M0 0L4 4M4 0L0 4" stroke="${c.dim}" stroke-width="0.7"/>`);
    const jib = 46 + r() * 24;
    const dir = left ? -1 : 1;
    const ty = y - h;
    let o = `<rect x="${n(x - 2)}" y="${n(ty)}" width="4" height="${n(h)}" fill="${lattice}"/><path d="M${n(x - 2)} ${n(ty)}V${n(y)}M${n(x + 2)} ${n(ty)}V${n(y)}" stroke="${c.dim}" stroke-width="0.8"/>`;
    o += `<rect x="${n(Math.min(x, x + dir * jib))}" y="${n(ty)}" width="${n(jib)}" height="3" fill="${lattice}"/><rect x="${n(Math.min(x, x + dir * jib))}" y="${n(ty)}" width="${n(jib)}" height="0.8" fill="${c.dim}"/>`;
    o += `<rect x="${n(Math.min(x, x - dir * 18))}" y="${n(ty)}" width="18" height="2.4" fill="${c.dim}"/><rect x="${n(x - dir * 16 - 3)}" y="${n(ty + 2)}" width="6" height="5" fill="${c.dim}"/>`;
    o += `<path d="M${n(x)} ${n(ty - 9)}L${n(x + dir * jib * 0.7)} ${n(ty)}M${n(x)} ${n(ty - 9)}L${n(x - dir * 16)} ${n(ty)}" stroke="${c.dim}" stroke-width="0.6"/><rect x="${n(x - 0.8)}" y="${n(ty - 9)}" width="1.6" height="9" fill="${c.dim}"/>`;
    const hx = x + dir * jib * 0.62;
    o += `<path d="M${n(hx)} ${n(ty + 3)}V${n(ty + 30 + r() * 30)}" stroke="${c.dim}" stroke-width="0.6"/>`;
    beacons.push([x, ty - 9], [x + dir * jib, ty + 1]);
    return o;
  }

  /** The top of a slab: setbacks with a mast, a slanted roof, an open frame, a helipad, a spire, a sign, or a flat roof with its clutter. */
  function crown(x: number, w: number, top: number, c: Coat, quiet: boolean): string {
    const roll = r();
    let o = "";
    if (roll < 0.17 && w > 34) {
      const a = w * 0.74;
      const b = w * 0.46;
      o += `<rect x="${n(x + (w - a) / 2)}" y="${n(top - 16)}" width="${n(a)}" height="17" fill="${c.top}"/><rect x="${n(x + (w - b) / 2)}" y="${n(top - 28)}" width="${n(b)}" height="13" fill="${c.top}"/>`;
      o += mast(x + w / 2, top - 28, 22 + r() * 24, c);
      if (on) lights += `<rect x="${n(x + (w - a) / 2)}" y="${n(top - 16)}" width="${n(a)}" height="1.2" fill="${pick(NEON)}" opacity="${n3(k.neon * (quiet ? 0.5 : 0.85))}"/>`;
    } else if (roll < 0.32) {
      const up = Math.min(w * 0.5, 44);
      const hi = r() < 0.5 ? x + w : x;
      const lo = hi === x ? x + w : x;
      o += `<path d="M${n(lo)} ${n(top + 0.5)}L${n(hi)} ${n(top - up)}V${n(top + 0.5)}Z" fill="${c.top}"/>`;
      if (on) lights += `<path d="M${n(lo)} ${n(top)}L${n(hi)} ${n(top - up)}" stroke="${pick(NEON)}" stroke-width="1.4" opacity="${n3(k.neon * (quiet ? 0.5 : 0.9))}"/>`;
    } else if (roll < 0.45) {
      o += `<path d="M${n(x + 3)} ${n(top)}V${n(top - 22)}H${n(x + w - 3)}V${n(top)}H${n(x + w - 6)}V${n(top - 19)}H${n(x + 6)}V${n(top)}Z" fill="${c.top}"/>`;
      if (on) lights += `<rect x="${n(x + 6)}" y="${n(top - 21)}" width="${n(w - 12)}" height="1.4" fill="${pick(NEON)}" opacity="${n3(k.neon * (quiet ? 0.5 : 0.8))}"/>`;
    } else if (roll < 0.56 && w > 38) {
      o += `<rect x="${n(x - 5)}" y="${n(top - 4)}" width="${n(w + 10)}" height="3" fill="${c.top}"/><path d="M${n(x + 4)} ${n(top - 1)}L${n(x + 10)} ${n(top + 4)}M${n(x + w - 4)} ${n(top - 1)}L${n(x + w - 10)} ${n(top + 4)}" stroke="${c.dim}" stroke-width="1.4"/>`;
      beacons.push([x - 4, top - 5], [x + w + 4, top - 5]);
    } else if (roll < 0.67) o += spire(x + w / 2, top, Math.max(4, w * 0.24), 30 + r() * 46, c);
    else if (roll < 0.8 && w > 34 && !quiet) o += roofSign(x, w, top, c);
    else if (roll < 0.86 && !quiet && !craned) {
      craned = true;
      o += `<rect x="${n(x + 2)}" y="${n(top - 12)}" width="${n(w - 4)}" height="13" fill="${pattern(6, 6, `<path d="M0 0H6V6" stroke="${c.dim}" stroke-width="0.8" fill="none"/>`)}"/>`;
      o += crane(x + w * (0.3 + r() * 0.4), top - 12, 34 + r() * 26, c, x + w / 2 > vx);
    } else o += clutter(x, w, top, c, 1);
    return o;
  }
  /** A slab: glass and windows, its side, a crown, neon up its edges or round its floors after dark. */
  function slab(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    let o = flank(x, w, top, c, depth) + front(x, top, w, c);
    // Its face: windows, or a wall of light panels, or circuits glowing down it.
    const face = !quiet && r() < 0.14 ? "panels" : !quiet && r() < 0.12 ? "circuit" : "windows";
    if (face === "panels") {
      for (let y = top + 5; y < base - 6; y += 22) {
        const bright = r();
        o += `<rect x="${n(x + 3)}" y="${n(y)}" width="${n(w - 6)}" height="19" fill="${lin(x, y, x + w, y + 19, [
          [0, k.day ? k.edge : "#bfe8ff", k.day ? 0.4 : 0.18 + bright * 0.4],
          [1, k.day ? k.edge : "#3a8cff", k.day ? 0.15 : 0.05 + bright * 0.2],
        ])}"/>`;
      }
      if (on) shine.push({ x: x + w / 2, w: w * 0.6, color: "#9fdcff", k: 0.5 });
    } else if (face === "circuit") {
      o += windows(x + 2, top + 5, w - 4, base - top - 5, pick(tiles.mid), litA * 0.4);
      lights += circuit(x + 3, top + 15, w - 6, Math.min(base - top - 35, 360), pick([PINK, VIOLET]), r);
      if (on) shine.push({ x: x + w / 2, w: w * 0.7, color: PINK, k: 0.6 });
    } else o += windows(x + 3, top + 6, w - 6, base - top - 6, pick(tiles.mid), winA(quiet));
    // By day the glass holds the sky: a glint across it.
    if (k.day) o += `<path d="M${n(x)} ${n(top + w * 1.5)}L${n(x + w)} ${n(top + w * 0.7)}V${n(top + w)}L${n(x)} ${n(top + w * 1.8)}Z" fill="${k.edge}" opacity="0.13"/>`;
    o += edge(x, w, top) + crown(x, w, top, c, quiet) + cap(x, w, top);
    const col = pick(NEON);
    const a = k.neon * (late && r() < 0.5 ? 0.3 : 0.9) * (quiet ? 0.5 : 1);
    if (on) lights += `<rect x="${n(x + 2)}" y="${n(top + 2)}" width="${n(w - 4)}" height="1.4" fill="${pick(NEON)}" opacity="${n3(k.neon * (quiet ? 0.5 : 0.85))}"/>`;
    if (r() < 0.36) {
      const count = 1 + Math.floor(r() * (quiet ? 1 : 3));
      for (let i = 0; i < count; i++) {
        const sx = x + 3 + ((w - 6) * (i + 0.5)) / count;
        lights += strip(sx, top + 4, base, i % 2 ? col : pick(NEON), a, 1);
        if (on && !quiet) shine.push({ x: sx, w: 2, color: col, k: 0.8 });
      }
    } else if (!quiet && r() < 0.5) for (let y = top + 18; y < base - 20; y += 26 + r() * 50) lights += band(x, y, w, col, a * 0.85);
    if (on && !quiet) shine.push({ x: x + w / 2, w: w * 0.5, color: pick(k.win), k: 0.35 * k.lit });
    return o;
  }

  /** Stepped back as it climbs (three or four tiers), a lit ledge at each, a spire on top. */
  function stepped(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    const shares = r() < 0.5 ? [0.58, 0.26, 0.16] : [0.46, 0.24, 0.17, 0.13];
    const tall = base - top;
    let y = base - tall * shares[0]!;
    let o = flank(x, w, y, c, depth);
    const tile = pick([tiles.mid[3]!, tiles.mid[2]!]);
    let tx0 = x;
    let tw = w;
    let foot = base;
    const col = pick(NEON);
    for (const share of shares) {
      y = foot - tall * share;
      o += front(tx0, y, tw, c, foot) + windows(tx0 + 3, y + 5, tw - 6, foot - y - 7, tile, winA(quiet)) + edge(tx0, tw, y, foot);
      o += `<rect x="${n(tx0 - 1.5)}" y="${n(y - 1)}" width="${n(tw + 3)}" height="2.6" fill="${c.top}"/>` + cap(tx0 - 1.5, tw + 3, y - 1);
      if (on) lights += band(tx0 - 1, y + 2, tw + 2, col, k.neon * (quiet ? 0.45 : 0.85));
      foot = y;
      tx0 += tw * 0.15;
      tw *= 0.7;
    }
    o += spire(x + w / 2, foot, Math.max(4, tw * 0.5), 26 + r() * 40, c);
    if (on && !quiet) shine.push({ x: x + w / 2, w: w * 0.5, color: col, k: 0.6 });
    return o;
  }

  /** A round tower: floors in curving bands (we look up at them), a dome or a ringed deck or a bare top. */
  function round(t: Plot, c: Coat): string {
    const { x, w, top, quiet } = t;
    const cx = x + w / 2;
    const g = roundness(x, w, c);
    const bow = (y: number) => w * 0.09 * Math.max(0, Math.min(1, (eye - y) / Math.max(1, eye - H * 0.05)));
    let o = `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${g}"/>`;
    o += `<path d="M${n(x)} ${n(top + 0.5)}Q${n(cx)} ${n(top - 2 * bow(top))} ${n(x + w)} ${n(top + 0.5)}Z" fill="${g}"/>`;
    const roll = r();
    const tip = r();
    // The floors: glass bands between the slabs, some lit after dark.
    let glassD = "";
    let litD = "";
    const step = 9 + Math.floor(r() * 4);
    for (let y = top + 8; y < base - 4; y += step) {
      const d = `M${n(x + 1)} ${n(y)}Q${n(cx)} ${n(y - 2 * bow(y))} ${n(x + w - 1)} ${n(y)}`;
      glassD += d;
      if (!k.day && r() < (quiet ? 0.25 : 0.45) * (0.4 + k.lit * 0.6)) litD += d;
    }
    const glassC = k.day ? lin(x, 0, x + w, 0, [[0, tint(c.dim, "#0a1424", 0.3), 1], [sun.side > 0 ? 0.75 : 0.25, tint(c.body, k.edge, 0.55), 1], [1, tint(c.dim, "#0a1424", 0.3), 1]]) : tint(c.body, "#000000", 0.45);
    o += `<path d="${glassD}" stroke="${glassC}" stroke-width="${n(step * 0.45)}" fill="none"/>`;
    if (litD) lights += `<path d="${litD}" stroke="${pick(k.win)}" stroke-width="${n(step * 0.4)}" fill="none" opacity="${n3(litA * (quiet ? 0.45 : 0.8))}"/>`;
    if (roll < 0.4) {
      const dh = w * 0.42;
      o += `<path d="M${n(x + 1)} ${n(top - bow(top))}A${n(w / 2 - 1)} ${n(dh)} 0 0 1 ${n(x + w - 1)} ${n(top - bow(top))}Z" fill="${g}"/>`;
      o += mast(cx, top - bow(top) - dh, 16 + tip * 20, c);
      if (on) lights += `<path d="M${n(x + 1)} ${n(top - bow(top))}Q${n(cx)} ${n(top - 3 * bow(top))} ${n(x + w - 1)} ${n(top - bow(top))}" stroke="${pick(NEON)}" stroke-width="1.6" fill="none" opacity="${n3(k.neon * (quiet ? 0.5 : 0.9))}"/>`;
    } else if (roll < 0.75) {
      const dy = top - 14;
      o += `<rect x="${n(x + w * 0.2)}" y="${n(dy)}" width="${n(w * 0.6)}" height="15" fill="${g}"/>`;
      o += `<ellipse cx="${n(cx)}" cy="${n(top - 1)}" rx="${n(w * 0.64)}" ry="${n(Math.max(2.5, w * 0.07))}" fill="${c.top}"/>`;
      o += mast(cx, dy, 20 + tip * 30, c);
      if (on) lights += `<path d="M${n(cx - w * 0.64)} ${n(top - 1)}A${n(w * 0.64)} ${n(Math.max(2.5, w * 0.07))} 0 0 0 ${n(cx + w * 0.64)} ${n(top - 1)}" stroke="${pick([CYAN, PINK, AMBER])}" stroke-width="1.6" fill="none" opacity="${n3(k.neon * (quiet ? 0.5 : 0.95))}"/>`;
    } else o += clutter(x + w * 0.15, w * 0.7, top - bow(top), c, 1);
    // Neon rings round it now and then.
    if (on && !quiet && r() < 0.6) {
      const col = pick(NEON);
      for (let y = top + 30 + r() * 40; y < base - 30; y += 60 + r() * 90) lights += `<path d="M${n(x)} ${n(y)}Q${n(cx)} ${n(y - 2 * bow(y))} ${n(x + w)} ${n(y)}" stroke="${col}" stroke-width="5" opacity="${n3(k.neon * 0.16)}" fill="none"/><path d="M${n(x)} ${n(y)}Q${n(cx)} ${n(y - 2 * bow(y))} ${n(x + w)} ${n(y)}" stroke="${col}" stroke-width="1.4" opacity="${n3(k.neon * 0.9)}" fill="none"/>`;
      shine.push({ x: cx, w: w * 0.6, color: col, k: 0.6 });
    }
    return o;
  }

  /** Two towers, one taller, with a lit bridge between them. */
  function twin(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    const a = w * 0.4;
    const second = top + (base - top) * (0.12 + r() * 0.2);
    const leftTall = r() < 0.5;
    const tops = leftTall ? [top, second] : [second, top];
    const tile = pick(tiles.mid);
    let o = "";
    for (const [i, tt] of tops.entries()) {
      const tx0 = x + i * (w - a);
      o += flank(tx0, a, tt, c, depth) + front(tx0, tt, a, c) + windows(tx0 + 2, tt + 5, a - 4, base - tt - 5, tile, winA(quiet)) + edge(tx0, a, tt);
      o += tt === top ? spire(tx0 + a / 2, tt, a * 0.5, 30 + r() * 30, c) + cap(tx0, a, tt) : `<rect x="${n(tx0 + 2)}" y="${n(tt - 6)}" width="${n(a - 4)}" height="6.5" fill="${c.top}"/>` + cap(tx0 + 2, a - 4, tt - 6);
      if (on) lights += `<rect x="${n(tx0 + 2)}" y="${n(tt + 2)}" width="${n(a - 4)}" height="1.2" fill="${CYAN}" opacity="${n3(k.neon * (quiet ? 0.5 : 0.85))}"/>`;
    }
    const by = second + (base - second) * (0.12 + r() * 0.3);
    o += `<rect x="${n(x + a - 1)}" y="${n(by)}" width="${n(w - 2 * a + 2)}" height="10" fill="${c.dim}"/><rect x="${n(x + a - 1)}" y="${n(by)}" width="${n(w - 2 * a + 2)}" height="1.6" fill="${c.top}"/>`;
    const bridge = `<rect x="${n(x + a)}" y="${n(by + 3.5)}" width="${n(w - 2 * a)}" height="3.5" fill="${k.day ? tint(c.body, k.edge, 0.5) : pick(k.win)}" opacity="${n3(k.day ? 0.8 : litA * 0.9)}"/>`;
    if (k.day) o += bridge;
    else lights += bridge;
    if (on && !quiet) shine.push({ x: x + w / 2, w: w - 2 * a, color: pick(k.win), k: 0.5 });
    return o;
  }

  /** Tiers with flared eaves, their tips turned up, lanterns hung from them; a pointed roof. */
  function eaves(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    let o = flank(x, w, top, c, depth) + front(x, top, w, c);
    o += windows(x + 3, top + 6, w - 6, base - top - 6, pick(tiles.low), winA(quiet)) + edge(x, w, top);
    const roof = k.day ? tint(c.body, "#7a2a34", 0.5) : tint(c.body, "#000000", 0.4);
    const e = Math.max(4, w * 0.1);
    const step = 30 + r() * 16;
    let d = "";
    let lamps = "";
    const eave = (y: number, wide: number) => {
      d += `M${n(x - wide - 3)} ${n(y - 7)}L${n(x - wide + 3)} ${n(y - 3)}H${n(x + w + wide - 3)}L${n(x + w + wide + 3)} ${n(y - 7)}L${n(x + w + wide)} ${n(y)}H${n(x - wide)}Z`;
    };
    for (let y = top + step; y < base - 24; y += step) {
      eave(y, e);
      for (let lx = x - e + 2; lx <= x + w + e - 2; lx += Math.max(8, (w + 2 * e - 4) / 4)) lamps += `<rect x="${n(lx - 1.2)}" y="${n(y + 2)}" width="2.4" height="3.2" rx="1" fill="${pick([RED, AMBER, RED])}"/>`;
    }
    // The roof: sloping in to a ridge, its tips up, a finial.
    eave(top, e + 2);
    o += `<path d="${d}" fill="${roof}"/>`;
    if (snow) o += `<path d="${d}" fill="none" stroke="#eef2fa" stroke-width="1.2" opacity="0.7"/>`;
    o += `<path d="M${n(x - e)} ${n(top - 3)}Q${n(x + w * 0.25)} ${n(top - 8)} ${n(x + w * 0.3)} ${n(top - 18)}H${n(x + w * 0.7)}Q${n(x + w * 0.75)} ${n(top - 8)} ${n(x + w + e)} ${n(top - 3)}Z" fill="${roof}"/>`;
    o += `<rect x="${n(x + w / 2 - 0.8)}" y="${n(top - 30)}" width="1.6" height="13" fill="${roof}"/><circle cx="${n(x + w / 2)}" cy="${n(top - 24)}" r="2" fill="${roof}"/>`;
    if (on) {
      lights += `<g opacity="${n3(k.neon * (quiet ? 0.5 : 1))}">${lamps}</g>`;
      lights += `<path d="${d}" fill="none" stroke="${pick([PINK, RED, AMBER])}" stroke-width="0.9" opacity="${n3(k.neon * (quiet ? 0.4 : 0.8))}"/>`;
      if (!quiet) shine.push({ x: x + w / 2, w: w * 0.8, color: RED, k: 0.5 });
    } else o += `<g opacity="0.7">${lamps}</g>`;
    return o;
  }

  /** A block of flats: balconies, windows lit warm, what stands on its roof; a small sign after dark. */
  function block(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    let o = flank(x, w, top, c, depth) + front(x, top, w, c);
    o += windows(x + 2, top + 4, w - 4, base - top - 4, pick(tiles.low), winA(quiet)) + edge(x, w, top);
    if (w > 24 && r() < 0.7) {
      const bx = x + 3 + r() * w * 0.2;
      o += `<rect x="${n(bx)}" y="${n(top + 8)}" width="${n(Math.min(x + w - 3 - bx, w * (0.4 + r() * 0.4)))}" height="${n(base - top - 10)}" fill="${balconies}"/>`;
    }
    o += `<rect x="${n(x - 1)}" y="${n(top - 1.5)}" width="${n(w + 2)}" height="2" fill="${c.top}"/>`;
    o += clutter(x, w, top - 1.5, c, 1) + cap(x - 1, w + 2, top - 1.5);
    if (on && !quiet && r() < 0.5) {
      const col = pick([PINK, CYAN, AMBER, MINT, RED]);
      const sign = word(2 + Math.floor(r() * 2), col);
      const sx = x + 3 + r() * Math.max(0, w - 6 - sign.w * 1.2);
      const sy = top + 10 + r() * Math.max(0, base - top - 40);
      lights += `<rect x="${n(sx - 2)}" y="${n(sy - 2)}" width="${n(sign.w * 1.2 + 4)}" height="${n(sign.h * 1.2 + 4)}" fill="#0c0614" opacity="0.7"/>` + sign.svg(sx, sy, 1.2);
      shine.push({ x: sx + sign.w * 0.6, w: 8, color: col, k: 0.5 });
    }
    return o;
  }

  /** A low hall under a dome: ribs across it, lights round its foot. */
  function dome(t: Plot, c: Coat, depth: number): string {
    const { x, w, top, quiet } = t;
    const wall = base - (base - top) * 0.5;
    const dh = Math.min(w * 0.4, base - wall);
    let o = flank(x, w, wall, c, depth) + front(x, wall, w, c) + windows(x + 3, wall + 5, w - 6, base - wall - 5, pick(tiles.low), winA(quiet));
    const g = roundness(x, w, c);
    o += `<path d="M${n(x + 2)} ${n(wall)}A${n(w / 2 - 2)} ${n(dh)} 0 0 1 ${n(x + w - 2)} ${n(wall)}Z" fill="${g}"/>`;
    let ribs = "";
    for (const f of [0.2, 0.38, 0.62, 0.8]) ribs += `M${n(x + w * f)} ${n(wall - dh * Math.sqrt(1 - (2 * f - 1) ** 2) + 0.5)}Q${n(x + w * (0.5 + (f - 0.5) * 0.3))} ${n(wall - dh * 0.98)} ${n(x + w / 2)} ${n(wall - dh)}`;
    o += `<path d="${ribs}" stroke="${c.dim}" stroke-width="1" fill="none" opacity="0.7"/><rect x="${n(x)}" y="${n(wall - 1.5)}" width="${n(w)}" height="2.5" fill="${c.top}"/>`;
    o += mast(x + w / 2, wall - dh, 10 + r() * 10, c);
    if (on) {
      let dots = "";
      for (let lx = x + 4; lx < x + w - 2; lx += 6) dots += `<circle cx="${n(lx)}" cy="${n(wall + 2)}" r="1" fill="${quiet ? "#bfe8ff" : pick([CYAN, PINK, AMBER, "#bfe8ff"])}"/>`;
      lights += `<g opacity="${n3(k.neon * (quiet ? 0.5 : 1))}">${dots}</g><ellipse cx="${n(x + w / 2)}" cy="${n(wall - dh * 0.4)}" rx="${n(w * 0.55)}" ry="${n(dh * 0.9)}" fill="${radial(x + w / 2, wall - dh * 0.4, w * 0.55, [
        [0, VIOLET, 0.16 * k.neon],
        [1, VIOLET, 0],
      ])}"/>`;
    }
    return o;
  }

  const build = (kind: Kind, t: Plot, c: Coat, depth: number) =>
    kind === "slab" ? slab(t, c, depth) : kind === "stepped" ? stepped(t, c, depth) : kind === "round" ? round(t, c) : kind === "twin" ? twin(t, c, depth) : kind === "eaves" ? eaves(t, c, depth) : kind === "dome" ? dome(t, c, depth) : block(t, c, depth);

  // ---- far off: great towers standing out of the haze ----
  // A needle with a pod, a tower flaring into a crown, twin spires: hazier than anything, risen
  // from the glow.
  const landmark = (kind: number, x: number, top: number) => {
    const col = tint(pick(mats), k.far, 0.45);
    const body = lin(0, top, 0, base, [
      [0, tint(col, fogTo, 0.25), 1],
      [1, tint(col, fogTo, 0.7), 1],
    ]);
    const lit = (y: number, w: number) => {
      if (on) lights += `<rect x="${n(x - w / 2)}" y="${n(y)}" width="${n(w)}" height="2" fill="${pick([CYAN, PINK, "#ffe0b0"])}" opacity="${n3(k.neon * 0.6)}"/>`;
    };
    if (kind === 0) {
      const pod = top + 40;
      s += `<path d="M${n(x - 3)} ${n(pod)}L${n(x - 9)} ${n(base)}H${n(x + 9)}L${n(x + 3)} ${n(pod)}Z" fill="${body}"/>`;
      s += `<ellipse cx="${n(x)}" cy="${n(pod)}" rx="22" ry="6" fill="${body}"/><rect x="${n(x - 15)}" y="${n(pod - 16)}" width="30" height="16" fill="${body}"/><ellipse cx="${n(x)}" cy="${n(pod - 16)}" rx="17" ry="4.5" fill="${body}"/><rect x="${n(x - 1)}" y="${n(top - 30)}" width="2" height="${n(pod - top + 14)}" fill="${body}"/>`;
      lit(pod - 11, 28);
      if (on) lights += `<ellipse cx="${n(x)}" cy="${n(pod)}" rx="22" ry="6" fill="none" stroke="${CYAN}" stroke-width="1" opacity="${n3(k.neon * 0.6)}"/>`;
      beacons.push([x, top - 30]);
    } else if (kind === 1) {
      const w = 50;
      s += `<path d="M${n(x - w / 2)} ${n(base)}V${n(top + 40)}L${n(x - w / 2 - 12)} ${n(top)}H${n(x + w / 2 + 12)}L${n(x + w / 2)} ${n(top + 40)}V${n(base)}Z" fill="${body}"/>`;
      s += `<rect x="${n(x - w / 2)}" y="${n(top + 60)}" width="${n(w)}" height="${n(base - top - 60)}" fill="${tiles.far[0]!}" opacity="${n3(litA * 0.5)}"/>`;
      for (const f of [-0.6, -0.2, 0.2, 0.6]) s += `<rect x="${n(x + f * (w / 2 + 6) - 0.6)}" y="${n(top + 2)}" width="1.2" height="36" fill="${tint(col, fogTo, 0.1)}"/>`;
      s += spire(x, top, 10, 60, { body: col, top: tint(col, fogTo, 0.3), foot: col, lit: tint(col, fogTo, 0.4), dim: tint(col, fogTo, 0.2) });
      lit(top + 40, w);
    } else {
      const w = 64;
      s += `<rect x="${n(x - w / 2)}" y="${n(top + 70)}" width="${n(w)}" height="${n(base - top - 70)}" fill="${body}"/><rect x="${n(x - w * 0.34)}" y="${n(top + 40)}" width="${n(w * 0.68)}" height="31" fill="${body}"/>`;
      for (const f of [-0.2, 0.2]) s += `<path d="M${n(x + f * w - 6)} ${n(top + 41)}L${n(x + f * w)} ${n(top - 50)}L${n(x + f * w + 6)} ${n(top + 41)}Z" fill="${body}"/>`;
      s += `<rect x="${n(x - w * 0.2)}" y="${n(top + 4)}" width="${n(w * 0.4)}" height="5" fill="${body}"/>`;
      s += `<rect x="${n(x - w / 2 + 3)}" y="${n(top + 76)}" width="${n(w - 6)}" height="${n(base - top - 76)}" fill="${tiles.far[1]!}" opacity="${n3(litA * 0.5)}"/>`;
      lit(top + 70, w);
      beacons.push([x - w * 0.2, top - 50], [x + w * 0.2, top - 50]);
    }
  };
  {
    const spots: [number, number][] = [];
    const mid = vx + (r() - 0.5) * (wb - wa) * 0.4;
    spots.push([mid, base - base * (0.62 + r() * 0.12)]);
    if (wa > 140) spots.push([wa * 0.45, base - base * (0.55 + r() * 0.15)]);
    const right = (wb + (rail ? tx - 70 : W)) / 2;
    if (right - wb > 90 && Math.abs(right - tx) > 90) spots.push([right, base - base * (0.55 + r() * 0.15)]);
    else if (rail && W - tx > 150) spots.push([tx + 90 + r() * 30, base - base * (0.5 + r() * 0.15)]);
    const kinds = [0, 1, 2].sort(() => r() - 0.5);
    spots.forEach(([x, top], i) => own(() => landmark(kinds[i % 3]!, x, top)));
  }
  flush();

  // ---- the low city spread along the far shore ----
  for (let x = -12; x < W + 12; ) {
    const w = 10 + r() * 26;
    const top = shore - (r() < 0.1 ? H * (0.1 + r() * 0.12) : 14 + r() * 64);
    const at = x;
    own(() => {
      const x = at;
      const col = tint(tint(pick(mats), k.far, 0.5), fogTo, 0.28);
      s += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${col}"/>`;
      s += windows(x + 1, top + 3, w - 2, base - top - 3, pick(tiles.far), litA * 0.8);
      const roll = r();
      const roof = tint(col, k.day ? "#000000" : fogTo, 0.12);
      if (roll < 0.16) s += `<path d="M${n(x - 1)} ${n(top + 0.5)}L${n(x + w / 2)} ${n(top - w * 0.35)}L${n(x + w + 1)} ${n(top + 0.5)}Z" fill="${roof}"/>`;
      else if (roll < 0.32) {
        s += `<rect x="${n(x + w * 0.5)}" y="${n(top - 12 - r() * 16)}" width="1" height="30" fill="${roof}"/>`;
        if (r() < 0.4) beacons.push([x + w * 0.5 + 0.5, top - 12]);
      } else if (roll < 0.46) s += `<rect x="${n(x + w * 0.2)}" y="${n(top - 7)}" width="${n(w * 0.6)}" height="7.5" fill="${col}"/>`;
      else if (roll < 0.54) s += `<path d="M${n(x + 1)} ${n(top + 0.5)}A${n(w / 2 - 1)} ${n(w * 0.32)} 0 0 1 ${n(x + w - 1)} ${n(top + 0.5)}Z" fill="${roof}"/>`;
      else if (roll < 0.64) s += clutter(x, w, top, { body: col, top: col, foot: col, lit: col, dim: roof }, 0.6);
      s += cap(x, w, top);
      if (on && r() < 0.28) lights += `<rect x="${n(x + 1)}" y="${n(top)}" width="${n(w - 2)}" height="1" fill="${pick(NEON)}" opacity="${n3(k.neon * 0.55)}"/>`;
    });
    x += w * (0.6 + r() * 0.5);
  }
  flush();
  s += `<rect x="0" y="${n(H * 0.3)}" width="${n(W)}" height="${n(base - H * 0.3)}" fill="${lin(0, H * 0.3, 0, base, [
    [0, k.glow, 0],
    [1, k.glow, k.glowA * 0.5],
  ])}"/>`;

  // ---- the towers of the middle city ----
  // Gaps between them show the far city; behind the words they keep lower; beside the stacked
  // tower they keep out of its way.
  const towers: (Plot & { kind: Kind })[] = [];
  for (let x = -30; x < W + 30; ) {
    const w = 40 + r() * 58;
    const quiet = !side(x, x + w);
    const byRing = Math.abs(x + w / 2 - tx) < w / 2 + 64;
    if (r() < (quiet ? 0.42 : 0.26)) {
      x += 18 + r() * 54;
      continue;
    }
    // Beside the words, mid-rises among the towers and only now and then a very tall one.
    const size = r();
    const hf = byRing ? 0.24 + r() * 0.14 : quiet ? 0.26 + r() * 0.2 : size < 0.35 ? 0.3 + r() * 0.18 : size < 0.82 ? 0.5 + r() * 0.22 : 0.74 + r() * 0.14;
    const roll = r();
    const kind: Kind = w > 62 && roll < 0.12 ? "twin" : roll < 0.52 ? "slab" : roll < 0.7 ? "stepped" : roll < 0.9 ? "round" : "eaves";
    towers.push({ x, w: kind === "eaves" ? Math.min(w, 56) : w, top: base - base * hf, quiet, kind });
    x += w * (0.82 + r() * 0.34);
  }
  for (const t of [...towers].sort((a, b) => Math.abs(b.x + b.w / 2 - vx) - Math.abs(a.x + a.w / 2 - vx))) s += own(() => build(t.kind, t, coat(k.mid, k.day ? 0.25 : 0.38), 0.8));
  flush();

  // Screens and signs on the towers either side of the words.
  let ads = "";
  let near = "";
  const faces = [robotPortrait, foxMask];
  let faceNo = 0;
  for (const t of towers) {
    if (t.quiet || t.x < 8 || t.x + t.w > W - 8 || base - Math.max(0, t.top) < 160 || Math.abs(t.x + t.w / 2 - tx) < t.w / 2 + 50) continue;
    if (t.kind !== "slab" && t.kind !== "eaves") continue;
    const roll = t.kind === "eaves" ? 0.6 : r();
    if (roll < 0.34 && t.w > 48 && faceNo < faces.length) {
      const pic = faces[faceNo++]!();
      const u = Math.max(1.5, Math.min(3, Math.floor(((t.w - 8) / pic.w) * 2) / 2));
      const sx = Math.round((t.x + (t.w - pic.w * u) / 2) / u) * u;
      const sy = Math.round((Math.max(t.top, 0) + 30 + r() * 80) / u) * u;
      ads += led(pic, sx, sy, u, faceNo === 1 ? ["#062a3a", "#0a5a6a"] : ["#3a0614", "#1a0610"], faceNo === 1 ? CYAN : RED);
      shine.push({ x: sx + (pic.w * u) / 2, w: pic.w * u * 0.6, color: faceNo === 1 ? CYAN : RED, k: 0.7 });
    } else if (roll < 0.5 && t.w > 40) {
      // A ticker of made-up letters round the tower.
      const y = Math.max(t.top, 0) + 60 + r() * 200;
      const bg = pick([AMBER, CYAN, PINK, MINT]);
      ads += `<rect x="${n(t.x)}" y="${n(y - 4)}" width="${n(t.w)}" height="22" fill="${bg}" opacity="0.16"/><rect x="${n(t.x)}" y="${n(y)}" width="${n(t.w)}" height="14" fill="#0c0614"/>`;
      ads += letters(Array.from({ length: Math.floor((t.w - 6) / 12) }, () => Math.floor(r() * 10)), bg).svg(t.x + 4, y + 3, 1.6);
      shine.push({ x: t.x + t.w / 2, w: t.w * 0.8, color: bg, k: 0.6 });
    } else if (roll < 0.8) {
      // A vertical sign of made-up letters.
      const count = 3 + Math.floor(r() * 4);
      const u = 1.6;
      const sign = letters(Array.from({ length: count }, () => Math.floor(r() * 10)), "#ffffff", true);
      const sx = t.x + (r() < 0.5 ? 4 : t.w - 16);
      const sy = Math.max(t.top, 0) + 40 + r() * 140;
      const bg = pick([RED, AMBER, PINK, CYAN, MINT]);
      const sw = sign.w * u + 6;
      const sh = sign.h * u + 8;
      ads += `<rect x="${n(sx - 4)}" y="${n(sy - 4)}" width="${n(sw + 8)}" height="${n(sh + 8)}" fill="${bg}" opacity="0.18"/><rect x="${n(sx)}" y="${n(sy)}" width="${n(sw)}" height="${n(sh)}" fill="${bg}"/>`;
      ads += sign.map(() => "#140a1e").svg(sx + 3, sy + 4, u);
      shine.push({ x: sx + sw / 2, w: sw, color: bg, k: 0.7 });
    }
  }

  s += `<g${light} opacity="${n3(k.screens)}">${ads}</g>`;

  // ---- a deck from the stacked tower across to the street's own building ----
  let decks = "";
  const deck = (x0: number, x1: number, y: number, depth: number) => {
    const face = tint(k.near, k.mid, 0.5);
    let o = `<path d="M${n(x0)} ${n(y)}H${n(x1)}L${n(x1 - 6)} ${n(y + 4)}H${n(x0)}Z" fill="${tint(face, k.edge, k.day ? 0.4 : 0.2)}"/>`;
    o += `<rect x="${n(x0)}" y="${n(y + 4)}" width="${n(x1 - x0 - 6)}" height="${n(depth)}" fill="${lin(0, y + 4, 0, y + 4 + depth, [
      [0, tint(face, k.edge, 0.12), 1],
      [1, tint(face, "#000000", 0.3), 1],
    ])}"/>`;
    if (depth > 12) o += `<rect x="${n(x0 + 4)}" y="${n(y + 8)}" width="${n(x1 - x0 - 14)}" height="${n(depth - 9)}" fill="${tiles.mid[0]!}" opacity="${n3(litA * 0.9)}"/>`;
    o += `<path d="M${n(x0 + 20)} ${n(y + 4 + depth)}L${n(x0 + 50)} ${n(y + 40 + depth)}M${n(x1 - 40)} ${n(y + 4 + depth)}L${n(x1 - 70)} ${n(y + 40 + depth)}" stroke="${face}" stroke-width="3"/>`;
    if (snow) o += `<rect x="${n(x0)}" y="${n(y - 1.6)}" width="${n(x1 - x0)}" height="2" fill="#e8eef8" opacity="0.85"/>`;
    decks += o;
    if (on) {
      lights += `<rect x="${n(x0)}" y="${n(y + 4 + depth)}" width="${n(x1 - x0 - 6)}" height="26" fill="${lin(0, y + 4 + depth, 0, y + 30 + depth, [
        [0, CYAN, k.neon * 0.26],
        [1, CYAN, 0],
      ])}"/>`;
      for (let x = x0 + 6; x < x1 - 10; x += 9) lights += `<rect x="${n(x)}" y="${n(y + depth + 1)}" width="4" height="1.6" fill="#bfe8ff" opacity="${n3(k.neon * 0.9)}"/>`;
      lights += `<rect x="${n(x0)}" y="${n(y + 6)}" width="${n(x1 - x0 - 6)}" height="1.2" fill="${pick([CYAN, PINK, AMBER])}" opacity="${n3(k.neon * 0.7)}"/>`;
    }
  };
  if (rail) own(() => deck(tx + 36, W + 10, H * 0.34, 10));
  s += decks;
  flush();

  // Haze between the middle city and the low streets in front of it.
  s += `<rect x="0" y="${n(H * 0.36)}" width="${n(W)}" height="${n(base - H * 0.36)}" fill="${lin(0, H * 0.36, 0, base, [
    [0, k.glow, 0],
    [1, k.glow, k.glowA * 0.4],
  ])}"/>`;

  // ---- the low streets in front: flats, shophouses with eaves, a dome, now and then a slab ----
  const lows: (Plot & { kind: Kind })[] = [];
  for (let x = -20; x < W + 20; ) {
    const w = 26 + r() * 50;
    const quiet = !side(x, x + w);
    if (r() < 0.14) {
      x += 8 + r() * 26;
      continue;
    }
    const hf = 0.05 + r() * (quiet ? 0.1 : 0.16);
    const roll = r();
    const kind: Kind = roll < 0.6 ? "block" : roll < 0.76 ? "eaves" : roll < 0.86 && w > 40 ? "dome" : "slab";
    lows.push({ x, w, top: base - base * hf, quiet, kind });
    x += w * (0.86 + r() * 0.3);
  }
  for (const t of [...lows].sort((a, b) => Math.abs(b.x + b.w / 2 - vx) - Math.abs(a.x + a.w / 2 - vx))) s += own(() => build(t.kind, t, coat(k.day ? k.mid : k.near, k.day ? 0.12 : 0.3), 1.2));
  flush();

  // ---- either side of the words: the mural tower, the stacked tower ----

  // The mural tower beside the words: her face, great on its screen, a net of hexagons above.
  const room = (rail ? tx - 52 : W - 10) - (wb + 10);
  const muralLeft = room < 96 && wa > 190;
  const mw = Math.min(176, muralLeft ? wa - 60 : room);
  if (mw >= 96) {
    const mX = muralLeft ? Math.max(10, wa - 40 - mw) : wb + 10;
    const mTop = H * 0.06;
    s += `<rect x="${n(mX)}" y="${n(mTop)}" width="${n(mw)}" height="${n(base - mTop)}" fill="${lin(mX, 0, mX + mw, 0, [
      [0, tint(k.near, k.edge, 0.2), 1],
      [0.5, k.near, 1],
      [1, tint(k.near, "#000000", 0.4), 1],
    ])}"/>`;
    s += `<rect x="${n(mX + 4)}" y="${n(mTop + 74 + 44 * Math.max(2, Math.floor((mw - 14) / 32)) + 40)}" width="${n(mw - 8)}" height="${n(base)}" fill="${tiles.mid[0]!}" opacity="${n3(litA * 0.9)}"/>`;
    const pic = bobPortrait();
    const u = Math.max(2, Math.floor((mw - 14) / pic.w));
    const sx = Math.round((mX + (mw - pic.w * u) / 2) / u) * u;
    const sy = Math.round((mTop + 74) / u) * u;
    near += led(pic, sx, sy, u, ["#5a0a4a", "#1a0640"], PINK);
    near += `<rect x="${n(sx)}" y="${n(sy + pic.h * u + 6)}" width="${n(pic.w * u)}" height="22" fill="${PINK}"/>`;
    near += letters([3, 7, 1, 8, 4], "#1a0620").svg(sx + 8, sy + pic.h * u + 12, 2);
    const hexes = pattern(18, 10.4, `<path d="M4.5 0H13.5L18 5.2L13.5 10.4H4.5L0 5.2Z" stroke="${PINK}" stroke-width="1.2" fill="none"/>`);
    near += `<rect x="${n(mX + 6)}" y="${n(mTop + 8)}" width="${n(mw - 12)}" height="58" fill="${hexes}" opacity="0.85"/>`;
    lights += strip(mX + 1, mTop, base, VIOLET, k.neon * 0.9, 1.2) + strip(mX + mw - 1, mTop, base, VIOLET, k.neon * 0.9, 1.2);
    shine.push({ x: sx + (pic.w * u) / 2, w: pic.w * u * 0.7, color: PINK, k: 1 });
  }
  flush();
  s += `<g${light} opacity="${n3(k.screens)}">${near}</g>`;

  // ---- the stacked tower, over the noodle stall ----
  s += stackedTower(tx, Math.max(36, H * 0.08), base);

  function stackedTower(x: number, top: number, foot: number): string {
    const metal = (x0: number, x1: number) =>
      lin(x0, 0, x1, 0, [
        [0, tint(k.mid, k.edge, 0.45), 1],
        [0.45, k.mid, 1],
        [1, tint(k.mid, "#000000", 0.45), 1],
      ]);
    const ringColor = on ? CYAN : "#b8c6d8";
    const drum = top + 58;
    const ringY = drum + 18;
    const shaftTop = drum + 62;
    const sw = 50;
    let o = `<rect x="${n(x - 1)}" y="${n(top)}" width="2" height="${n(drum - top - 14)}" fill="${metal(x - 1, x + 1)}"/>`;
    beacons.push([x, top + 2]);
    o += `<path d="M${n(x - 18)} ${n(drum)}Q${n(x - 17)} ${n(drum - 22)} ${n(x)} ${n(drum - 24)}Q${n(x + 17)} ${n(drum - 22)} ${n(x + 18)} ${n(drum)}Z" fill="${metal(x - 18, x + 18)}"/>`;
    const ring = (front: boolean) => {
      const d = `M${n(x - 54)} ${n(ringY)}A54 13 0 0 ${front ? 0 : 1} ${n(x + 54)} ${n(ringY)}`;
      return `<path d="${d}" stroke="${ringColor}" stroke-width="12" opacity="${on ? 0.18 : 0.1}"/><path d="${d}" stroke="${ringColor}" stroke-width="4" opacity="${on ? 0.95 : 0.7}"/><path d="${d}" stroke="#ffffff" stroke-width="1.2" opacity="${on ? 0.9 : 0.4}"/>`;
    };
    o += `<g${on ? light : ""}>${ring(false)}</g>`;
    o += `<rect x="${n(x - 22)}" y="${n(drum)}" width="44" height="40" rx="4" fill="${metal(x - 22, x + 22)}"/>`;
    if (on) o += `<g${light}>${[8, 16, 24, 32].map((dy) => `<rect x="${n(x - 18)}" y="${n(drum + dy)}" width="36" height="2" fill="#bfe8ff" opacity="0.7"/>`).join("")}</g>`;
    o += `<g${on ? light : ""}>${ring(true)}</g>`;
    o += `<path d="M${n(x - 12)} ${n(drum + 40)}L${n(x - 14)} ${n(shaftTop - 10)}H${n(x + 14)}L${n(x + 12)} ${n(drum + 40)}Z" fill="${metal(x - 14, x + 14)}"/>`;
    o += `<path d="M${n(x - sw / 2 - 6)} ${n(shaftTop)}L${n(x - 14)} ${n(shaftTop - 12)}H${n(x + 14)}L${n(x + sw / 2 + 6)} ${n(shaftTop)}Z" fill="${metal(x - sw / 2, x + sw / 2)}"/>`;
    o += `<path d="M${n(x - sw / 2)} ${n(shaftTop)}H${n(x + sw / 2)}L${n(x + sw / 2 + 10)} ${n(foot)}H${n(x - sw / 2 - 10)}Z" fill="${metal(x - sw / 2 - 10, x + sw / 2 + 10)}"/>`;
    let strips = "";
    for (const dx of [-sw / 2 + 3, -8, 8, sw / 2 - 3]) strips += `<rect x="${n(x + dx - 0.7)}" y="${n(shaftTop + 4)}" width="1.4" height="${n(foot - shaftTop - 4)}" fill="${on ? CYAN : "#9aa8bc"}" opacity="${on ? 0.8 : 0.4}"/>`;
    o += `<g${on ? light : ""}>${strips}</g>`;
    // Round sign drums stacked down its shaft, each a screen: letters, a target, a sound wave.
    const drums: [number, string, number][] = [
      [shaftTop + 60, PINK, 0],
      [shaftTop + 130, CYAN, 1],
      [shaftTop + 196, AMBER, 2],
    ];
    for (const [y, col, kind] of drums) {
      if (y + 40 > foot - 150) break; // the stall hides the bottom of the shaft
      o += signDrum(x, y, 78, 34, col, kind);
    }
    if (on) shine.push({ x, w: 40, color: CYAN, k: 0.9 });
    return o;
  }

  function signDrum(x: number, y: number, w: number, h: number, col: string, kind: number): string {
    const rim = 5;
    const body = lin(x - w / 2, 0, x + w / 2, 0, [
      [0, tint(k.mid, k.edge, 0.4), 1],
      [0.5, k.mid, 1],
      [1, tint(k.mid, "#000000", 0.5), 1],
    ]);
    let o = `<ellipse cx="${n(x)}" cy="${n(y + h)}" rx="${n(w / 2)}" ry="${rim}" fill="${body}"/><rect x="${n(x - w / 2)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${body}"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w / 2)}" ry="${rim}" fill="${tint(k.mid, k.edge, 0.3)}"/>`;
    // The screen wraps the drum's front.
    const sx = x - w * 0.36;
    const swd = w * 0.72;
    let screenArt = `<rect x="${n(sx)}" y="${n(y + 6)}" width="${n(swd)}" height="${n(h - 10)}" fill="${lin(sx, 0, sx + swd, 0, [
      [0, "#120618", 1],
      [0.5, "#24103a", 1],
      [1, "#120618", 1],
    ])}"/>`;
    if (kind === 0) screenArt += `<rect x="${n(sx)}" y="${n(y + 6)}" width="${n(swd)}" height="${n(h - 10)}" fill="${col}" opacity="0.85"/>` + letters([2, 5, 0, 9], "#1a0620").svg(sx + 6, y + 13, 2);
    else if (kind === 1) {
      const cx = x;
      const cy = y + h / 2 + 1;
      for (const [rr, c2] of [
        [11, col],
        [7.5, PINK],
        [4, col],
      ] as const)
        screenArt += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${rr}" stroke="${c2}" stroke-width="2"/>`;
      screenArt += letters([4], col).svg(sx + 4, y + 11, 1.6) + letters([6], col).svg(sx + swd - 12, y + 11, 1.6);
    } else for (let i = 0; i < 12; i++) screenArt += `<rect x="${n(sx + 4 + i * ((swd - 8) / 12))}" y="${n(y + h - 6 - (4 + ((i * 7) % 13)))}" width="${n((swd - 8) / 12 - 1.4)}" height="${n(4 + ((i * 7) % 13))}" fill="${i % 3 ? col : PINK}"/>`;
    o += on || k.day ? `<g${light} opacity="${n3(k.screens)}">${screenArt}</g>` : screenArt;
    // Neon rims, top and bottom.
    if (on) o += `<g${light}><path d="M${n(x - w / 2)} ${n(y + 1)}A${n(w / 2)} ${rim} 0 0 0 ${n(x + w / 2)} ${n(y + 1)}" stroke="${col}" stroke-width="2" opacity="${n3(k.neon)}"/><path d="M${n(x - w / 2)} ${n(y + h)}A${n(w / 2)} ${rim} 0 0 0 ${n(x + w / 2)} ${n(y + h)}" stroke="${col}" stroke-width="2" opacity="${n3(k.neon)}"/><ellipse cx="${n(x)}" cy="${n(y + h / 2)}" rx="${n(w * 0.75)}" ry="${n(h)}" fill="${radial(x, y + h / 2, w * 0.75, [
      [0, col, 0.2],
      [1, col, 0],
    ])}"/></g>`;
    shine.push({ x, w: w * 0.6, color: col, k: 0.8 });
    return o;
  }

  // ---- sky traffic: streaks along the lanes, and a few cars ----
  let traffic = "";
  for (const lane of [0.2, 0.3, 0.42, 0.53]) {
    const y = H * lane;
    for (let x = r() * 60; x < W; x += 30 + r() * 100) {
      const len = 8 + r() * 22;
      const going = r() < 0.5;
      // Never behind the words: a streak under a line of text reads as crossing it out.
      if ((k.day && !going) || !side(x, x + len)) continue;
      traffic += `<rect x="${n(x)}" y="${n(y + (going ? 0 : 4))}" width="${n(len)}" height="1.6" rx="0.8" fill="${lin(x, 0, x + len, 0, going ? [
        [0, "#ffffff", 0],
        [1, "#f4f8ff", 0.95],
      ] : [
        [0, RED, 0.95],
        [1, RED, 0],
      ])}"/>`;
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = r() < 0.5 ? r() * Math.max(10, wa - 40) : wb + r() * (W - wb);
    const y = H * (0.18 + r() * 0.36);
    const left = r() < 0.5;
    const body = tint(k.near, k.edge, 0.25);
    traffic += `<path d="M${n(x)} ${n(y + 3)}Q${n(x + 2)} ${n(y)} ${n(x + 7)} ${n(y)}H${n(x + 13)}Q${n(x + 17)} ${n(y + 1)} ${n(x + 18)} ${n(y + 4)}H${n(x)}Z" fill="${body}"/>`;
    if (on) traffic += `<circle cx="${n(left ? x + 1 : x + 17)}" cy="${n(y + 3)}" r="1.1" fill="#ffffff"/><circle cx="${n(left ? x + 17 : x + 1)}" cy="${n(y + 3)}" r="0.9" fill="${RED}"/><rect x="${n(x + 3)}" y="${n(y + 4)}" width="12" height="2" fill="${lin(0, y + 4, 0, y + 6, [
      [0, CYAN, 0.6],
      [1, CYAN, 0],
    ])}"/>`;
  }
  s += k.day ? `<g opacity="0.3">${traffic.replace(/#f4f8ff|#ff4458/g, "#20263a")}</g>` : `<g${light}>${traffic}</g>`;

  // ---- the front: low blocks along the waterfront ----
  for (let x = -10; x < W; ) {
    const w = 26 + r() * 56;
    const top = base - 18 - r() * 54;
    if (Math.abs(x + w / 2 - tx) < 44) {
      x += w;
      continue;
    }
    const at = x;
    own(() => {
      const x = at;
      const c = coat(k.day ? k.mid : k.near, k.day ? 0.2 : 0.5);
      s += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${lin(x, 0, x + w, 0, [
        [0, sun.side < 0 ? c.lit : tint(c.body, k.edge, 0.1), 1],
        [0.4, c.body, 1],
        [1, sun.side > 0 ? c.lit : c.dim, 1],
      ])}"/>`;
      s += `<rect x="${n(x + 2)}" y="${n(top + 4)}" width="${n(w - 4)}" height="${n(base - top - 6)}" fill="${pick(tiles.low)}" opacity="${n3(k.day ? 0.5 : Math.max(0.18, k.lit) * 0.95)}"/>`;
      s += `<rect x="${n(x - 1)}" y="${n(top - 1.5)}" width="${n(w + 2)}" height="2" fill="${c.top}"/>`;
      if (r() < 0.55) s += clutter(x, w, top - 1.5, c, 0.8);
      s += cap(x - 1, w + 2, top - 1.5);
      if (on && r() < 0.35 && side(x, x + w)) {
        const col = pick([RED, AMBER, PINK, MINT, CYAN]);
        lights += `<rect x="${n(x + 4)}" y="${n(top + 6)}" width="${n(Math.min(26, w - 8))}" height="7" fill="${col}" opacity="${n3(k.neon)}"/>` + letters([Math.floor(r() * 10), Math.floor(r() * 10)], "#140a1e").svg(x + 6, top + 7, 1);
        shine.push({ x: x + 4 + Math.min(26, w - 8) / 2, w: 10, color: col, k: 0.6 });
      }
    });
    x += w + r() * 3;
  }

  // ---- the waterfront: a promenade of lamps, and the water holding the city's lights ----
  s += `<rect x="0" y="${n(base)}" width="${n(W)}" height="5" fill="${tint(k.near, k.edge, 0.15)}"/>`;
  s += `<rect x="0" y="${n(base + 5)}" width="${n(W)}" height="${n(H - base - 5)}" fill="${lin(0, base + 5, 0, H, [
    [0, tint(k.near, k.glow, 0.35), 1],
    [1, k.near, 1],
  ])}"/>`;
  if (k.day) s += `<rect x="0" y="${n(base + 5)}" width="${n(W)}" height="${n(H - base - 5)}" fill="${pattern(40, 6, `<rect x="4" y="2" width="14" height="1" fill="${k.edge}" opacity="0.35"/><rect x="24" y="5" width="10" height="1" fill="${k.edge}" opacity="0.25"/>`)}"/>`;
  let water = "";
  for (const sh of shine) {
    if (!on) break;
    for (let y = base + 7; y < H - 6; y += 3 + r() * 4) {
      if (r() > 0.7) continue;
      const w = Math.max(1.5, sh.w * (0.3 + r() * 0.7));
      water += `<rect x="${n(sh.x - w / 2 + (r() - 0.5) * 4)}" y="${n(y)}" width="${n(w)}" height="1.2" fill="${sh.color}" opacity="${n3(sh.k * (0.18 + r() * 0.3) * (1 - (y - base) / (H - base)) * 1.4)}"/>`;
    }
  }
  let lamps = "";
  for (let x = 10; x < W; x += 28) lamps += `<circle cx="${n(x)}" cy="${n(base + 1.5)}" r="1.4" fill="#ffd89a"/><circle cx="${n(x)}" cy="${n(base + 1.5)}" r="5" fill="#ffd89a" opacity="0.18"/>`;
  s += `<g${light}>${lights}${water}</g>`;
  s += `<g${light} opacity="${n3(on ? 1 : 0.5)}">${lamps}</g>`;

  // ---- the beacons, blinking, drawn last ----
  if (beacons.length) {
    const dots = beacons.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="1.8" fill="${RED}"/><circle cx="${n(x)}" cy="${n(y)}" r="5" fill="${RED}" opacity="0.25"/>`).join("");
    s += p.look.animated && !k.day ? `<g${p.move("px-beacon", undefined, 0, 1.6)}>${dots}</g>` : `<g opacity="${k.day ? 0.35 : 1}">${dots}</g>`;
  }
  return s;
}

/** A thin neon line with its glow round it. */
const strip = (x: number, y1: number, y2: number, color: string, a: number, wide = 1.4) =>
  `<rect x="${n(x - wide * 2.5)}" y="${n(y1)}" width="${n(wide * 5)}" height="${n(y2 - y1)}" fill="${color}" opacity="${n3(a * 0.14)}"/><rect x="${n(x - wide / 2)}" y="${n(y1)}" width="${n(wide)}" height="${n(y2 - y1)}" fill="${color}" opacity="${n3(a)}"/>`;

/** A band of neon round a tower's floor, with its glow. */
const band = (x: number, y: number, w: number, color: string, a: number) =>
  `<rect x="${n(x)}" y="${n(y - 3)}" width="${n(w)}" height="8" fill="${color}" opacity="${n3(a * 0.14)}"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="2" fill="${color}" opacity="${n3(a)}"/>`;

/** Glowing circuit traces down a tower's face: runs that turn at right angles, ending in pads. */
function circuit(x: number, y: number, w: number, h: number, color: string, r: () => number): string {
  let d = "";
  let pads = "";
  const traces = Math.max(4, Math.round(w / 7));
  for (let i = 0; i < traces; i++) {
    let px = x + 3 + r() * (w - 6);
    let py = y + r() * h * 0.3;
    d += `M${n(px)} ${n(py)}`;
    const turns = 2 + Math.floor(r() * 4);
    for (let t = 0; t < turns; t++) {
      if (t % 2 === 0) py = Math.min(y + h, py + 20 + r() * (h / 3));
      else px = Math.max(x + 2, Math.min(x + w - 2, px + (r() - 0.5) * w * 0.8));
      d += `L${n(px)} ${n(py)}`;
    }
    pads += `<rect x="${n(px - 1.6)}" y="${n(py - 1.6)}" width="3.2" height="3.2" fill="${color}"/>`;
  }
  return `<path d="${d}" stroke="${color}" stroke-width="5" opacity="0.14" fill="none"/><path d="${d}" stroke="${color}" stroke-width="1.3" opacity="0.85" fill="none"/>${pads}`;
}

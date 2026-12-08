// The Cyberpunk theme: a city of glass and neon, told in pixel art over the course of the day.
//
// The sidebar is a brick building covered in graffiti (vector spray paint, graffiti.ts): a water
// tower on its roof, a neon sign beside the clock that switches the city's lights, plain brick
// behind the page list, and at the street a shop's shutter with a throw-up across it, a side door
// and a lamp. The page itself looks out over the city: towers in three planes of haze, sky lanes,
// and the tower with a ring of light round its crown standing over a noodle stall. Behind the
// glass the skyline goes on. Up the right of the page the stall keeps a small cast: the cook, a
// courier with a hover-bike, a robot cat and a delivery drone; when she's eating, a thief is
// never far off (the chase pictures at the end of this file).
//
// Morning: shutters going up, the first drones, the cat stretching. Afternoon: the lunch rush,
// the courier eating at the counter. Golden hour: the glass turns orange and the signs flicker
// on. Night: every sign lit, the ring blazing, the stall full of lanterns. The small hours: most
// windows dark, the far towers grey, a sign stuttering, the stall shut with one lantern left,
// the cat asleep.
//
// Built on the Medieval theme's pixel engine (pixel.ts); read shared/docs/medieval-theme.md for
// how pixel art is made, lit and moved, and docs/themes.md for the slots. Signs, screens and lit
// windows keep their own colours (`glow`); everything else is lit for the hour (`out`), and from
// golden hour on the signs throw their colour onto the glass and the street around them (`spill`).

import { hex, mix, toHex, type Rgb } from "../ambient/color";
import { stencilCat, tag, throwUp } from "./graffiti";
import { dayPart, lin, n, n3, pattern, radial, rng, SCENE_PANEL_WIDTH, type DayPart, type Paint } from "./kit";
import { grid, hash, Pix, ramp, shade, threshold, turnAt } from "./pixel";

/** Drawing units per pixel. */
const U = 2;

// ---- palette: ramps run dark to light ------------------------------------------------------

const INK = "#07070d";
const GLASS = ["#05070f", "#0a0f1d", "#10182c", "#17223c", "#1f2e4e", "#2a3d62", "#385078", "#4c6890"];
const STEEL = ["#0b0d13", "#151821", "#20242f", "#2d3240", "#3d4454", "#525b6e", "#6e788c", "#949eb2", "#c4ccda"];
const CONCRETE = ["#100f14", "#19171e", "#24212a", "#302c37", "#3e3a46", "#4f4a58", "#645e6e", "#7c7686"];
const ASPHALT = ["#09090e", "#101017", "#17171f", "#202029", "#2a2a35"];
// Light: lit windows, lamps, and the neon (each 0 = the halo's edge .. 5 = the tube's white core).
const WARM = ["#5a3414", "#9a5c22", "#d8913a", "#f6bd5e", "#ffdc96", "#fff2d0"];
const COOL = ["#123048", "#1e5476", "#3a86b4", "#74bde6", "#b6e4ff", "#e8f8ff"];
const PINK = ["#3e0a2a", "#7a1450", "#c22478", "#ff3fa0", "#ff86c6", "#ffd2ea"];
const CYAN = ["#04303a", "#086672", "#0fa8b6", "#2ee6f6", "#9cf6ff", "#e6ffff"];
const AMBER = ["#4a2004", "#8c440a", "#d8761a", "#ffae3a", "#ffd890", "#fff4d8"];
const VIOLET = ["#200c40", "#3c1878", "#6430c8", "#9466ff", "#c8b0ff", "#f0e8ff"];
const RED = ["#3a060c", "#7a0e1a", "#c8182c", "#ff4458", "#ff9aa6", "#ffe0e4"];
/** A neon tube when it's off: pale glass. */
const TUBE = "#8c8494";

// ---- light for the hour --------------------------------------------------------------------

type Grade = (c: string) => string;

function grader(part: DayPart): Grade {
  const memo = new Map<string, string>();
  const tone = (c: Rgb): Rgb => {
    const l = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
    const g = l * 255;
    switch (part) {
      case "morning": {
        // Dawn through the smog: rose on the glass, the shade a deep violet blue.
        const t = mix(c, hex(l > 0.42 ? "#ffc0c4" : "#2a2a5e"), Math.abs(l - 0.42) * 0.36);
        return [t[0] * 0.94 + 6, t[1] * 0.9 + 4, t[2] * 0.96 + 12];
      }
      case "afternoon": {
        // High sun in a haze: a little washed out, warm in the light, blue grey in the shade.
        const t = mix(mix(c, [g, g, g], 0.12), hex(l > 0.5 ? "#f6eedc" : "#2c3650"), Math.abs(l - 0.5) * 0.22);
        return [t[0] + 3, t[1] + 3, t[2] + 4];
      }
      case "golden": {
        // The sun low between the towers: the glass turns orange, the shade magenta.
        const t = mix(c, hex(l > 0.34 ? "#ff9a4c" : "#40184e"), Math.abs(l - 0.34) * 0.6 + 0.12);
        return [t[0] * 1.04, t[1] * 0.9, t[2] * 0.82];
      }
      case "night": {
        // The city's light is in its signs; everything else sinks into blue violet.
        const t = mix(c, [g, g, g], 0.35);
        return [t[0] * 0.3 + 10, t[1] * 0.3 + 10, t[2] * 0.46 + 30];
      }
      case "midnight": {
        // The small hours: darker still, and colder.
        const t = mix(c, [g, g, g], 0.55);
        return [t[0] * 0.22 + 6, t[1] * 0.25 + 9, t[2] * 0.36 + 22];
      }
    }
  };
  return (c) => {
    let o = memo.get(c);
    if (!o) memo.set(c, (o = toHex(tone(hex(c)))));
    return o;
  };
}

/** Light a sign throws on what's near it, in the drawing's art pixels. */
interface Light {
  x: number;
  y: number;
  r: number;
  color: Rgb;
  /** How strongly it colours things right beside it (0..1). */
  k: number;
}

interface Ctx {
  p: Paint;
  part: DayPart;
  r: () => number;
  grade: Grade;
  animated: boolean;
  u: number;
  lights: Light[];
}

function ctx(p: Paint, seed: number, u = U): Ctx {
  const part = dayPart(p.look);
  return { p, part, r: rng(seed), grade: grader(part), animated: p.look.animated, u, lights: [] };
}

/** The signs are on from golden hour. */
const signsOn = (part: DayPart) => part === "golden" || part === "night" || part === "midnight";
const dark = (part: DayPart) => part === "night" || part === "midnight";

const addLight = (c: Ctx, x: number, y: number, r: number, color: string, k: number) => {
  if (signsOn(c.part)) c.lights.push({ x, y, r, color: hex(color), k });
};

/** Lights a layer for the hour, lets the signs colour it, and writes it out with its top-left at (ox, oy). */
function out(c: Ctx, px: Pix, ox = 0, oy = 0, attrs = ""): string {
  px.map(c.grade);
  spill(c, px, ox, oy);
  return px.svg(ox * c.u, oy * c.u, c.u, attrs);
}

/**
 * What a lamp lights after dark (the stall, under its lanterns) keeps its own colour, warmed
 * and a little dimmed, instead of sinking into the night; by day it is lit like everything else.
 */
function lamplit(c: Ctx, px: Pix, ox = 0, oy = 0, attrs = ""): string {
  if (!dark(c.part)) return out(c, px, ox, oy, attrs);
  const k = c.part === "midnight" ? 0.7 : 0.86;
  px.map((col) => {
    const [r, g, b] = hex(col);
    return toHex([r * k + 12, g * k * 0.84 + 6, b * k * 0.62 + 6]);
  });
  return px.svg(ox * c.u, oy * c.u, c.u, attrs);
}

/** A layer that keeps its own light: neon, screens, lit windows, lamps. */
const glow = (c: Ctx, px: Pix, ox = 0, oy = 0, attrs = "") => px.svg(ox * c.u, oy * c.u, c.u, attrs);

/** Each light colours the pixels round it in three stepped bands, dithered where they meet (screened on). */
function spill(c: Ctx, px: Pix, ox: number, oy: number) {
  if (!c.lights.length) return;
  px.map((col, x, y) => {
    const ax = x + ox + 0.5;
    const ay = y + oy + 0.5;
    let rgb: Rgb | null = null;
    for (const l of c.lights) {
      const dx = ax - l.x;
      const dy = ay - l.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= l.r * l.r) continue;
      const band = Math.min(3, Math.floor((1 - Math.sqrt(d2) / l.r) * 3 + threshold(x + ox, y + oy)));
      if (band <= 0) continue;
      const k = (band / 3) * l.k;
      const [r, g, b] = (rgb ??= hex(col));
      rgb = [255 - (255 - r) * (1 - (l.color[0] / 255) * k), 255 - (255 - g) * (1 - (l.color[1] / 255) * k), 255 - (255 - b) * (1 - (l.color[2] / 255) * k)];
    }
    return rgb ? toHex(rgb) : col;
  });
}

/**
 * Pictures of one thing that take turns, in the order listed: `period` seconds for the round,
 * which should split into hundredths per picture so the turns meet exactly. Two, three or four
 * pictures; when the art is still, only the first shows.
 */
function frames(c: Ctx, pics: Pix[], ox: number, oy: number, period: number, delay = 0, light: boolean | "lamp" = true): string {
  const write = (px: Pix) => (light === "lamp" ? lamplit(c, px, ox, oy) : light ? out(c, px, ox, oy) : glow(c, px, ox, oy));
  if (!c.animated) return write(pics[0]!);
  const cls = pics.length === 4 ? "px-f4" : pics.length === 3 ? "px-f3" : "px-f2";
  return pics.map((px, i) => `<g${c.p.move(cls, undefined, delay + turnAt(i, pics.length, period), period)}>${write(px)}</g>`).join("");
}

/** Something that drifts off and fades, a pixel at a time (steam, a dropped parcel's sparkle). */
function drift(c: Ctx, body: string, dx: number, dy: number, duration: number, delay: number, cls = "rise"): string {
  if (!c.animated) return "";
  const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / c.u));
  return `<g${c.p.move(`px-${cls}`, undefined, delay, duration, `--dx:${dx}px;--dy:${dy}px;--n:${steps}`)}>${body}</g>`;
}

/** A light that is dark most of the time and flashes now and then (beacons on the tower). */
function beacon(c: Ctx, body: string, period: number, delay: number): string {
  if (!c.animated) return body;
  return `<g${c.p.move("px-beacon", undefined, delay, period)}>${body}</g>`;
}

/** A shape marked in any colour, as a neon tube: lit from golden hour (with a halo), pale glass by day. */
function neon(c: Ctx, shape: Pix, pal: readonly string[], ox: number, oy: number, opts: { on?: boolean; buzz?: boolean } = {}): string {
  const on = opts.on ?? signsOn(c.part);
  const tube = new Pix(shape.w, shape.h);
  if (!on) {
    for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) if (shape.get(x, y)) tube.set(x, y, TUBE);
    return out(c, tube, ox, oy);
  }
  const halo = new Pix(shape.w + 4, shape.h + 4);
  for (let y = 0; y < shape.h; y++)
    for (let x = 0; x < shape.w; x++) {
      if (!shape.get(x, y)) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const hx = x + dx + 2;
          const hy = y + dy + 2;
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          if (d === 1) halo.set(hx, hy, pal[2]!);
          else if (d === 2 && !halo.get(hx, hy) && threshold(hx, hy) < 0.5) halo.set(hx, hy, pal[1]!);
        }
    }
  for (let y = 0; y < shape.h; y++)
    for (let x = 0; x < shape.w; x++) {
      if (!shape.get(x, y)) continue;
      tube.set(x, y, hash(x + ox, y + oy) % 4 ? pal[4]! : pal[5]!);
      halo.set(x + 2, y + 2, null);
    }
  let s = glow(c, halo, ox - 2, oy - 2, 'opacity="0.55"') + glow(c, tube, ox, oy);
  if (opts.buzz && c.animated) s = `<g${c.p.move("px-buzz", undefined, Math.round(c.r() * 40) / 10, 5 + Math.round(c.r() * 30) / 10)}>${s}</g>`;
  return `<g${c.p.light}>${s}</g>`;
}

// ---- signs: made-up letters, so no sign says anything (and none is anyone's brand) ---------

const LETTERS = [
  ["#####", "...#.", "..#..", "..#..", "..#.."],
  ["#.#.#", "#.#.#", "....#", "...#.", "##..."],
  ["..#..", "#####", "..#..", ".#.#.", "#...#"],
  ["#####", "#...#", "#####", "#...#", "#####"],
  [".###.", "....#", ".###.", "....#", ".###."],
  ["#....", "####.", "#....", "#....", ".####"],
  ["..#..", ".###.", "#.#.#", "..#..", "..#.."],
  ["####.", "...#.", "#####", "..#..", ".#..."],
  ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  ["#####", "#....", "###..", "#....", "#...."],
];

/** A row (or a column) of letters, 5 x 5 each with a pixel between, as a shape for `neon`. */
function lettering(indices: readonly number[], vertical = false): Pix {
  const n = indices.length;
  const px = new Pix(vertical ? 5 : n * 6 - 1, vertical ? n * 6 - 1 : 5);
  indices.forEach((k, i) => {
    const rows = LETTERS[k % LETTERS.length]!;
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row[x] === "#") px.set(vertical ? x : i * 6 + x, vertical ? i * 6 + y : y, "#fff");
    });
  });
  return px;
}

/** A bowl of noodles with chopsticks, as a neon shape (the stall's sign). */
const BOWL = grid(["......#.#", ".....#.#.", "....#.#..", "#########", ".#######.", "..#####..", "...###..."], { "#": "#fff" });

// ---- the tower with the ring (it stands in the view through the page) -----------------------

/** The ring round the crown: its far arc (behind the spire) or its near arc, lit or as chrome. */
/** `switchable`: a tap on it puts the city's lights out (not in the view, where it sits under the words). */
function ring(c: Ctx, cx: number, cy: number, side: "back" | "front", R: readonly [number, number] = [27, 7.5], r: readonly [number, number] = [21, 4.2], switchable = true): string {
  const inside = (x: number, y: number, rx: number, ry: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  const band = new Pix(2 * R[0] + 2, 2 * Math.ceil(R[1]) + 2);
  const ox = Math.floor(cx - R[0]) - 1;
  const oy = Math.floor(cy - R[1]) - 1;
  const on = signsOn(c.part);
  for (let y = 0; y < band.h; y++)
    for (let x = 0; x < band.w; x++) {
      const ax = x + ox;
      const ay = y + oy;
      if (!inside(ax, ay, R[0], R[1]) || inside(ax, ay, r[0], r[1])) continue;
      const near = ay + 0.5 >= cy;
      if ((side === "front") !== near) continue;
      // Its rim: the outermost pixel of the band, top and bottom.
      const rim = !inside(ax, ay + (near ? 1 : -1), R[0], R[1]);
      const lean = (ax - cx) / R[0]; // -1 on the left (lit) .. 1 on the right
      band.set(x, y, ramp(STEEL, (near ? 0.62 : 0.32) - lean * 0.18 + (rim ? 0.2 : 0), ax, ay));
    }
  // Chrome by day; from golden hour a neon tube runs inside it (and the chrome shows when the lights are put out).
  const chrome = out(c, new Pix(band.w, band.h).stamp(band, 0, 0), ox, oy);
  const poke = switchable ? c.p.poke("light") : "";
  if (!on) return `<g${poke}>${chrome}</g>`;
  const tube = new Pix(band.w, band.h);
  for (let y = 0; y < band.h; y++)
    for (let x = 0; x < band.w; x++) {
      if (!band.get(x, y)) continue;
      const ay = y + oy;
      const near = ay + 0.5 >= cy;
      const rim = !band.get(x, y + (near ? 1 : -1));
      tube.set(x, y, near ? (rim ? CYAN[5]! : c.part === "midnight" ? CYAN[2]! : CYAN[3]!) : rim ? CYAN[2]! : CYAN[1]!);
    }
  let s = glow(c, tube, ox, oy);
  if (side === "front") {
    // A light running round it: a bright stretch at four places on the near arc.
    const runs = [0.2, 0.42, 0.64, 0.86].map((f) => {
      const run = new Pix(band.w, band.h);
      const x0 = Math.round(f * band.w) - 3;
      for (let x = x0; x < x0 + 6; x++)
        for (let y = 0; y < band.h; y++) if (band.get(x, y) && y + oy + 0.5 >= cy + 2) run.set(x, y, CYAN[5]!);
      return run;
    });
    s += frames(c, runs, ox, oy, c.part === "midnight" ? 3.2 : 1.6, 0, false);
  }
  return `<g${poke}>${chrome}<g${c.p.light}>${s}</g></g>`;
}

// ---- the brick building (the sidebar) -------------------------------------------------------

/** Spray paint as the hour lights it; `lamp` (0..1) is how much the door's lamp lights it after dark. */
function sprayed(c: Ctx, lamp = 0): (col: string) => string {
  return (col) => {
    const graded = c.grade(col);
    if (!lamp || !dark(c.part)) return graded;
    const k = c.part === "midnight" ? 0.64 : 0.8;
    const [r, g, b] = hex(col);
    return toHex(mix(hex(graded), [r * k + 10, g * k * 0.86 + 6, b * k * 0.7 + 6], lamp));
  };
}

/** The pixels round the edge of a filled shape: a neon tube bent along it. */
function edgeOf(shape: Pix): Pix {
  const e = new Pix(shape.w, shape.h);
  for (let y = 0; y < shape.h; y++)
    for (let x = 0; x < shape.w; x++)
      if (shape.get(x, y) && (!shape.get(x - 1, y) || !shape.get(x + 1, y) || !shape.get(x, y - 1) || !shape.get(x, y + 1))) e.set(x, y, "#fff");
  return e;
}

/**
 * The sidebar: the blank brick side of an old building, sprayed at street level. On its roof a
 * water tower and an aerial against the sky; beside the clock a neon bolt in a ring on a board (the
 * city's light switch); behind the page list plain dark brick; down on the street a shop's
 * shutter under a throw-up, tags above it, a side door with a caged lamp and a stencil, rubbish bags.
 */
export function cyberpunkPanel(p: Paint, height: number): string {
  const c = ctx(p, 211);
  const { part, u } = c;
  const W = SCENE_PANEL_WIDTH / u;
  const H = Math.ceil(height / u);
  const gy = H - 6; // the sidewalk
  const roof = 34; // the parapet (the greeting and the clock sit just under it)
  const on = signsOn(part);
  const late = part === "midnight";
  const sign = { x: 102, y: 41 }; // the neon's board, 28 x 28, beside the clock
  const door = 92; // the side door, 18 wide
  const shut = { x0: 4, x1: 84, top: gy - 36 }; // the shop's shutter
  const lamp = { x: door + 9, y: gy - 40 };
  const wx = 24; // the water tower's middle

  addLight(c, sign.x + 14, sign.y + 14, 30, PINK[3]!, part === "golden" ? 0.2 : 0.34);
  addLight(c, lamp.x, lamp.y + 3, 40, WARM[3]!, late ? 0.18 : 0.3);

  const t = new Pix(W, H);
  // On the roof, against the sky: the water tower on its legs, a vent, an aerial.
  for (const x of [wx - 9, wx - 3, wx + 3, wx + 8]) t.rect(x, roof - 10, 1, 10, STEEL[x < wx ? 5 : 3]!);
  t.line(wx - 9, roof - 9, wx + 8, roof - 2, 0.8, STEEL[3]!).line(wx + 8, roof - 9, wx - 9, roof - 2, 0.8, STEEL[2]!);
  t.rect(wx - 11, roof - 25, 22, 15, (x, y) => ((x - wx + 11) % 3 === 2 ? WOOD[1]! : ramp(WOOD, 0.78 - (x - wx + 11) / 28 - (y - roof + 25) / 60, x, y)));
  for (const y of [roof - 22, roof - 17, roof - 12]) t.rect(wx - 11, y, 22, 1, (x) => STEEL[x < wx ? 4 : 2]!);
  t.poly(
    [
      [wx - 12, roof - 25],
      [wx + 12, roof - 25],
      [wx + 1, roof - 32],
      [wx - 1, roof - 32],
    ],
    (x, y) => ramp(STEEL, 0.62 - (x - wx + 12) / 34 - (y - roof + 32) / 40, x, y),
  );
  t.rect(wx, roof - 34, 1, 2, STEEL[6]!);
  t.rect(52, roof - 6, 7, 6, (x) => CONCRETE[x < 54 ? 5 : 3]!).rect(51, roof - 7, 9, 1, CONCRETE[6]!);
  t.rect(119, roof - 20, 1, 20, STEEL[5]!).rect(116, roof - 16, 7, 1, STEEL[4]!).rect(117, roof - 11, 5, 1, STEEL[4]!);
  // The parapet's coping, then the wall: old brick, a shade per brick and the mortar darker. Behind
  // the list the bricks sink a step, scattered, so the words stay easy to read.
  t.rect(0, roof, W, 1, CONCRETE[5]!).rect(0, roof + 1, W, 1, CONCRETE[3]!);
  const plain = (y: number) => Math.min(1, Math.max(0, (y - roof - 26) / 36)) * Math.min(1, Math.max(0, (gy - 62 - y) / 36));
  t.rect(0, roof + 2, W, gy - roof - 2, (x, y) => {
    const row = Math.floor((y - roof - 2) / 4);
    const col = x + (row % 2) * 3;
    const q = plain(y);
    if ((y - roof - 2) % 4 === 3 || col % 6 === 5) return BRICK[threshold(x, y) < q ? 0 : 1]!;
    const h = hash(Math.floor(col / 6) * 7 + 3, row * 13 + 5);
    const step = h % 10 < 5 ? 2 : h % 10 < 8 ? 3 : h % 10 < 9 ? 1 : 4;
    const sink = (h >>> 8) % 100 < q * 90 ? (step > 2 ? 2 : 1) : 0;
    return BRICK[Math.max(1, step - sink)]!;
  });
  // The shop's shutter between concrete jambs, its roller housing over it.
  t.rect(shut.x0 - 3, shut.top - 8, shut.x1 - shut.x0 + 6, gy - shut.top + 8, (x) => CONCRETE[x < shut.x0 - 1 ? 5 : x >= shut.x1 + 1 ? 2 : 3]!);
  t.rect(shut.x0 - 1, shut.top - 6, shut.x1 - shut.x0 + 2, 6, (x, y) => (y === shut.top - 6 ? STEEL[6]! : ramp(STEEL, 0.6 - (y - shut.top + 6) / 9 - (x - shut.x0) / 300, x, y)));
  t.rect(shut.x0, shut.top, shut.x1 - shut.x0, gy - shut.top, (_x, y) => [STEEL[2]!, STEEL[4]!, STEEL[3]!][(y - shut.top) % 3]!);
  t.rect(shut.x0, gy - 3, shut.x1 - shut.x0, 2, STEEL[5]!).rect(shut.x0 + 36, gy - 4, 8, 1, STEEL[6]!);
  // The side door in its frame, a step, and the lamp's bracket and cage over it.
  t.rect(door - 2, gy - 33, 22, 33, (x) => CONCRETE[x < door ? 5 : 3]!);
  t.rect(door, gy - 31, 18, 31, (x, y) => ramp(STEEL, 0.5 - (x - door) / 36 - (y - gy + 31) / 140, x, y));
  t.rect(door + 2, gy - 29, 14, 12, (x, y) => ramp(STEEL, 0.34 - (x - door) / 60, x, y));
  t.rect(door + 14, gy - 15, 2, 4, STEEL[7]!);
  t.rect(door - 3, gy - 1, 24, 1, CONCRETE[6]!);
  t.rect(lamp.x - 1, lamp.y - 3, 2, 3, STEEL[4]!).rect(lamp.x - 3, lamp.y, 6, 5, (x, y) => ((x + y) % 2 ? STEEL[3]! : STEEL[5]!));
  // Rubbish bags against the wall.
  for (const [x, w, h] of [
    [112, 11, 9],
    [121, 12, 11],
    [130, 7, 7],
  ] as const)
    t.ellipse(x + w / 2, gy - h / 2, w / 2, h / 2, (xx, yy) => ramp(HAIR, 0.95 - (xx - x) / (w * 1.3) - (yy - gy + h) / (h * 2.4), xx, yy)).rect(x + Math.floor(w / 2) - 1, gy - h - 1, 2, 2, HAIR[2]!);
  // The sidewalk in slabs, the kerb, a strip of road.
  t.rect(0, gy, W, 4, (x, y) => ((x + (y - gy > 1 ? 4 : 0)) % 9 === 0 ? CONCRETE[2]! : ramp(CONCRETE, 0.5 - (y - gy) * 0.06, x, y)));
  t.rect(0, gy + 4, W, 1, CONCRETE[6]!).rect(0, gy + 5, W, H - gy - 5, ASPHALT[2]!);
  festive(c, t, 125, gy);
  if (p.look.snow) t.snow("#e8eef8", 2, 5);
  let s = out(c, t);

  // Paint: an old tag the city painted over (the grey patch), a throw-up across the shutter signed
  // with a crowned tag, a stencil and a tag on the door, a tag beside it under the lamp, a tag up on
  // the water tower. All of the street's paint stays in the bottom 48 pixels, the room the sidebar
  // leaves at its foot (its last row, Trash, sits just above).
  const lit = sprayed(c, 1);
  const near = sprayed(c, 0.55);
  const high = sprayed(c, 0);
  const buffY = Math.round(roof + (gy - roof) * 0.56);
  s += tag(2, 18 * u, (buffY - 5) * u, 2.6, high(VIOLET[4]!), { opacity: 0.32, width: 2.2 });
  const buff = new Pix(W, H);
  buff.rect(8, buffY, 40, 15, (x, y) => ((y === buffY || y === buffY + 14) && hash(x, y) % 3 === 0 ? null : (x * 3 + y) % 29 === 0 ? CONCRETE[2]! : "#3a2d30"));
  s += out(c, buff);
  s += throwUp([0, 3, 1, 4], (shut.x0 + 4) * u, (shut.top + 7) * u, 46, -3, { fill: [lit(PINK[4]!), lit(VIOLET[3]!)], outline: lit("#140c1e"), edge: lit(CYAN[2]!), shine: lit("#ffffff") }, [0.12, 0.4, 0.57, 0.86]).svg;
  s += tag(0, 64 * u, (shut.top + 19) * u, 1.25, lit("#eef0f6"), { crown: true, tilt: -6, width: 1.3 });
  s += tag(1, 112 * u, (gy - 33) * u, 1.4, near(AMBER[3]!), { underline: true, tilt: -4, width: 1.4 });
  s += stencilCat((door + 4) * u, (gy - 28) * u, 20, lit("#eef0f6"), 0.75);
  s += tag(2, (door + 1) * u, (gy - 13) * u, 1.05, lit(CYAN[3]!), { width: 1.3 });
  s += tag(1, (wx - 9) * u, (roof - 21) * u, 1.2, high("#f2f2f6"), { width: 1.3 });

  // The lamp over the door, lit from golden hour.
  if (on) {
    const bulb = new Pix(W, H);
    const halo = new Pix(W, H);
    halo.ellipse(lamp.x, lamp.y + 2.5, 7, 6, (x, y) => (threshold(x, y) < 0.45 ? WARM[2]! : null));
    for (let y = lamp.y + 1; y < lamp.y + 4; y++) for (let x = lamp.x - 2; x < lamp.x + 2; x++) if ((x + y) % 2 === 0) bulb.set(x, y, WARM[5]!);
    s += `<g${c.p.light}>${glow(c, halo, 0, 0, 'opacity="0.4"')}${glow(c, bulb)}</g>`;
  }
  s += bulbs(c, 1, W - 2, roof + 3);

  // The neon beside the clock: a bolt in a ring, on a dark board. It's the city's light switch.
  const board = new Pix(W, H);
  board.rect(sign.x, sign.y, 28, 28, (x, y) => (x === sign.x || y === sign.y ? STEEL[3]! : STEEL[1]!));
  for (const [x, y] of [
    [2, 2],
    [25, 2],
    [2, 25],
    [25, 25],
  ] as const)
    board.set(sign.x + x, sign.y + y, STEEL[5]!);
  const ringShape = new Pix(28, 28).shape(0, 0, 28, 28, (x, y) => Math.hypot(x - 14, y - 14) >= 10.4 && Math.hypot(x - 14, y - 14) < 11.6, "#fff");
  const bolt = edgeOf(
    new Pix(28, 28).poly(
      [
        [16.5, 5],
        [8.5, 15.5],
        [13.5, 15.5],
        [11, 23.5],
        [19.5, 12],
        [14.5, 12],
        [17.5, 5],
      ],
      "#fff",
    ),
  );
  s += `<g${c.p.poke("light")}>${out(c, board)}${neon(c, ringShape, PINK, sign.x, sign.y)}${neon(c, bolt, CYAN, sign.x, sign.y, { buzz: late })}</g>`;

  // Rain: puddles on the sidewalk, holding the lights after dark.
  if (p.look.rain) {
    const wet = new Pix(W, H);
    for (const [x, w] of [
      [10, 9],
      [37, 6],
      [70, 12],
      [112, 8],
    ] as const)
      for (let i = 0; i < w; i++) {
        const tint = on ? [PINK, CYAN, WARM, AMBER][(x + i) % 4]![(i % 3) + 1]! : GLASS[6]!;
        wet.set(x + i, gy + 1, i === 0 || i === w - 1 ? CONCRETE[1]! : tint).set(x + i + 1, gy + 2, i < w - 2 ? (on ? tint : GLASS[5]!) : null);
      }
    s += on ? glow(c, wet, 0, 0, 'opacity="0.8"') : out(c, wet);
  }
  return s;
}

// ---- the view through the page ----------------------------------------------------------------

/** The city's colours for each part of the day: glow on the horizon, three depths of tower, how lit it is. */
const CITY: Record<DayPart, { glow: string; glowA: number; far: string; mid: string; near: string; edge: string; lit: number; neon: number; screens: number }> = {
  morning: { glow: "#e2a0b8", glowA: 0.55, far: "#8a7c98", mid: "#5a4e6c", near: "#2e2838", edge: "#c8b0d0", lit: 0.12, neon: 0.35, screens: 0.6 },
  afternoon: { glow: "#a8bcd8", glowA: 0.5, far: "#7c8aa6", mid: "#4c566e", near: "#262c3a", edge: "#c0d0e4", lit: 0.06, neon: 0.3, screens: 0.55 },
  golden: { glow: "#f08048", glowA: 0.62, far: "#8a5260", mid: "#4e2c40", near: "#24141e", edge: "#ffb080", lit: 0.6, neon: 0.85, screens: 0.9 },
  night: { glow: "#9a2cb0", glowA: 0.5, far: "#221838", mid: "#140e24", near: "#090712", edge: "#6a4aa0", lit: 1, neon: 1, screens: 1 },
  midnight: { glow: "#4a3470", glowA: 0.32, far: "#171420", mid: "#0f0d16", near: "#07060b", edge: "#3c3456", lit: 0.45, neon: 0.6, screens: 0.55 },
};
const NEON = ["#2ee6f6", "#ff3fa0", "#9a6bff", "#ffb347", "#5effc1", "#ff5a6a"];

/**
 * The page is a window on the city, drawn smooth (not in pixels). Front to back: two giant dark
 * towers traced with thin neon (one stands behind the words, so they read on its dark face), a
 * tower beside the words carrying a great mural screen, decks and sky bridges between the towers,
 * the tall towers of the middle city with their lit floors, neon and screens, the skyline in the
 * haze, and the waterfront with the city's lights in the water. The tower with the ring of light
 * stands over the noodle stall (`rail` is the page rail's width in units, 0 without one). The sky
 * is left out: the page's glass, and the sun or the moon through it, shows above the towers.
 * `width` and `height` are the page's size in units, a unit to a pixel.
 */
export function cyberpunkView(p: Paint, width: number, height: number, rail: number): string {
  const c = ctx(p, 97);
  const { part } = c;
  const W = width;
  const H = height;
  const k = CITY[part];
  const late = part === "midnight";
  const r = rng(4040 + Math.round(W / 97));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const tint = (a: string, b: string, t: number) => toHex(mix(hex(a), hex(b), t));
  const base = H - 40; // the waterfront, just behind the street along the bottom
  const tx = Math.max(60, rail ? W - 12 - rail * 0.53 : W * 0.8); // the ringed tower, over the stall
  const wordsEnd = rail ? W - rail - 120 : W * 0.7; // about where the lines of text end
  const sky = hex(p.look.sky[2] ?? k.glow);
  const far = toHex(mix(hex(k.far), sky, 0.3));
  const snow = p.look.snow;

  // Windows: fine irregular grids, a few of each colour, so no two faces look stamped.
  const windowSet = (colors: readonly string[], cw: number, ch: number, fill: number) => {
    const cols = 8;
    const rows = 10;
    let body = "";
    for (let y = 0; y < rows; y++) {
      const floor = r(); // whole floors lit, or dark, or scattered
      for (let x = 0; x < cols; x++) {
        const on = floor < 0.15 ? r() < 0.95 : floor < 0.3 ? r() < 0.08 : r() < fill;
        if (on) body += `<rect x="${x * cw}" y="${y * ch}" width="${n(cw * 0.62)}" height="${n(ch * 0.55)}" fill="${pick(colors)}" opacity="${n3(0.45 + r() * 0.55)}"/>`;
      }
    }
    return pattern(cw * cols, ch * rows, body);
  };
  const day = part === "morning" || part === "afternoon";
  const WARM = late ? ["#c8b48a", "#9a8a70"] : ["#ffd89a", "#ffc070", "#fff0c8"];
  const COOL = ["#bfe8ff", "#8ad8ff", "#e0f4ff"];
  const MIXED = [...WARM, ...COOL, "#ff9ad0"];
  const sets = {
    far: [windowSet(WARM, 3, 4, 0.35), windowSet(COOL, 3, 4, 0.3)],
    mid: [windowSet(WARM, 4, 5, 0.42), windowSet(COOL, 4, 5, 0.38), windowSet(MIXED, 5, 6, 0.4), windowSet(WARM, 6, 6, 0.5)],
    near: [windowSet(WARM, 5, 7, 0.5), windowSet(MIXED, 5, 7, 0.45)],
  };
  // By day the glass shows the sky instead: pale columns of reflection.
  const glassFace = (x: number, y: number, w: number, h: number, bodyColor: string) =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(x, y, x + w * 0.6, y + h, [[0, tint(bodyColor, k.edge, 0.55), 0.55], [0.5, bodyColor, 0], [1, tint(bodyColor, k.edge, 0.3), 0.35]])}"/>`;

  /** A thin neon line with its glow around it. */
  const strip = (x: number, y1: number, y2: number, color: string, a: number, wide = 1.4) =>
    `<rect x="${n(x - wide * 2.5)}" y="${n(y1)}" width="${n(wide * 5)}" height="${n(y2 - y1)}" fill="${color}" opacity="${n3(a * 0.14)}"/><rect x="${n(x - wide / 2)}" y="${n(y1)}" width="${n(wide)}" height="${n(y2 - y1)}" fill="${color}" opacity="${n3(a)}"/>`;
  const band = (x: number, y: number, w: number, color: string, a: number) =>
    `<rect x="${n(x)}" y="${n(y - 3)}" width="${n(w)}" height="8" fill="${color}" opacity="${n3(a * 0.14)}"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="2" fill="${color}" opacity="${n3(a)}"/>`;

  let s = "";
  let lights = ""; // everything the light switch puts out
  // The city's glow on the haze, behind everything.
  s += `<rect x="0" y="${n(H * 0.1)}" width="${n(W)}" height="${n(base - H * 0.1)}" fill="${lin(0, H * 0.1, 0, base, [[0, k.glow, 0], [0.5, k.glow, k.glowA * 0.45], [1, k.glow, k.glowA]])}"/>`;

  // ---- far: the skyline in the haze ----
  for (let x = -10; x < W + 10; ) {
    const w = 14 + r() * 30;
    const top = H * (0.22 + r() * 0.36);
    s += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${far}"/>`;
    if (r() < 0.3) s += `<rect x="${n(x + w / 2 - 0.6)}" y="${n(top - 20 - r() * 30)}" width="1.2" height="52" fill="${far}"/>`;
    if (!day) s += `<rect x="${n(x + 1)}" y="${n(top + 3)}" width="${n(w - 2)}" height="${n(base - top - 3)}" fill="${pick(sets.far)}" opacity="${n3(k.lit * 0.55)}"/>`;
    x += w + r() * 5;
  }
  s += `<rect x="0" y="${n(H * 0.25)}" width="${n(W)}" height="${n(base - H * 0.25)}" fill="${lin(0, H * 0.25, 0, base, [[0, k.glow, 0], [1, k.glow, k.glowA * 0.5]])}"/>`;

  // ---- middle: the tall towers ----
  type Tower = { x: number; w: number; top: number };
  const towers: Tower[] = [];
  for (let x = -20; x < W + 20; ) {
    const w = 40 + r() * 60;
    const nearRing = Math.abs(x + w / 2 - tx) < w / 2 + 40;
    const top = nearRing ? H * (0.55 + r() * 0.15) : H * (0.12 + r() * 0.36);
    towers.push({ x, w, top });
    x += w + 3 + r() * 16;
  }
  for (const t of towers) {
    const { x, w, top } = t;
    const body = lin(x, 0, x + w, 0, [[0, tint(k.mid, k.edge, 0.14), 1], [0.45, k.mid, 1], [1, tint(k.mid, "#000000", 0.35), 1]]);
    s += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${body}"/>`;
    const kind = r();
    if (kind < 0.28) s += `<rect x="${n(x + w * 0.15)}" y="${n(top - 20)}" width="${n(w * 0.7)}" height="21" fill="${body}"/><rect x="${n(x + w * 0.3)}" y="${n(top - 34)}" width="${n(w * 0.4)}" height="15" fill="${body}"/>`;
    else if (kind < 0.46) s += `<path d="M${n(x)} ${n(top + 1)}L${n(x + w)} ${n(top - 24)}V${n(top + 1)}Z" fill="${body}"/>`;
    else if (kind < 0.62) for (let i = 0; i < 4; i++) s += `<rect x="${n(x + w * (0.2 + i * 0.18))}" y="${n(top - 12)}" width="3" height="13" fill="${body}"/>`;
    else s += `<rect x="${n(x + w * 0.62)}" y="${n(top - 50)}" width="1.6" height="51" fill="${tint(k.mid, k.edge, 0.3)}"/>`;
    if (day) s += glassFace(x, top, w, base - top, k.mid);
    s += `<rect x="${n(x + 3)}" y="${n(top + 6)}" width="${n(w - 6)}" height="${n(base - top - 6)}" fill="${pick(sets.mid)}" opacity="${n3(Math.max(0.1, k.lit) * (0.6 + r() * 0.4))}"/>`;
    s += `<rect x="${n(x)}" y="${n(top)}" width="1" height="${n(base - top)}" fill="${k.edge}" opacity="0.4"/>`;
    const color = pick(NEON);
    const a = k.neon * (late && r() < 0.5 ? 0.3 : 0.85);
    if (r() < 0.4) {
      const count = 2 + Math.floor(r() * 4);
      for (let i = 0; i < count; i++) lights += strip(x + 4 + ((w - 8) * (i + 0.5)) / count, top + 4, base, i % 2 ? color : pick(NEON), a, 1);
    } else if (r() < 0.45) for (let y = top + 18; y < base - 20; y += 30 + r() * 44) lights += band(x, y, w, color, a * 0.85);
    lights += `<rect x="${n(x + 2)}" y="${n(top + 2)}" width="${n(w - 4)}" height="1.4" fill="${pick(NEON)}" opacity="${n3(k.neon * 0.8)}"/>`;
    if (!day && r() < 0.35) lights += beacon(c, `<circle cx="${n(x + w / 2)}" cy="${n(top - 3)}" r="1.6" fill="#ff3a4a"/>`, 1.6, n(r() * 1.6));
  }

  // Screens on the middle towers, away from the words.
  let ads = "";
  const placed = towers.filter((t) => t.w > 55 && base - t.top > 150 && t.x > wordsEnd - 20 && Math.abs(t.x + t.w / 2 - tx) > t.w / 2 + 40);
  for (const [i, t] of placed.slice(0, 3).entries()) {
    const sw = t.w * 0.75;
    const sh = Math.min(base - t.top - 60, sw * (1.1 + r() * 0.9));
    ads += screen(i % 4, t.x + (t.w - sw) / 2, t.top + 24 + r() * 30, sw, sh, pick(NEON), pick(NEON), r);
  }

  // Haze between the middle and the near towers.
  s += `<rect x="0" y="${n(H * 0.4)}" width="${n(W)}" height="${n(base - H * 0.4)}" fill="${lin(0, H * 0.4, 0, base, [[0, k.glow, 0], [1, k.glow, k.glowA * 0.4]])}"/>`;

  // ---- sky bridges right of the words, running behind the stall's side of the city ----
  const deckColor = tint(k.near, k.mid, 0.4);
  for (const y of [H * 0.24, H * 0.4]) {
    const x0 = wordsEnd + 20;
    const x1 = W + 10;
    s += `<rect x="${n(x0)}" y="${n(y)}" width="${n(x1 - x0)}" height="9" fill="${deckColor}"/><rect x="${n(x0)}" y="${n(y + 9)}" width="${n(x1 - x0)}" height="3" fill="${tint(deckColor, "#000000", 0.4)}"/>`;
    if (snow) s += `<rect x="${n(x0)}" y="${n(y - 1.5)}" width="${n(x1 - x0)}" height="1.8" fill="#e8eef8" opacity="0.85"/>`;
    lights += `<rect x="${n(x0)}" y="${n(y + 12)}" width="${n(x1 - x0)}" height="16" fill="${lin(0, y + 12, 0, y + 28, [[0, "#2ee6f6", k.neon * 0.22], [1, "#2ee6f6", 0]])}"/>`;
    for (let x = x0 + 6; x < x1 - 4; x += 14) lights += `<rect x="${n(x)}" y="${n(y + 4)}" width="6" height="1.6" fill="#bfe8ff" opacity="${n3(k.neon * 0.8)}"/>`;
  }

  // ---- the near giants ----
  // One behind the words: a dark face with thin neon at its edges, so the text reads on it.
  const gx = W * 0.16;
  const gw = Math.min(W * 0.34, Math.max(200, wordsEnd - gx - 60));
  const gTop = H * 0.04;
  const giant = lin(gx, 0, gx + gw, 0, [[0, tint(k.near, k.edge, 0.18), 1], [0.08, k.near, 1], [0.92, k.near, 1], [1, tint(k.near, "#000000", 0.5), 1]]);
  s += `<rect x="${n(gx)}" y="${n(gTop)}" width="${n(gw)}" height="${n(base - gTop)}" fill="${giant}"/>`;
  s += `<path d="M${n(gx + gw * 0.12)} ${n(gTop)}V${n(gTop - 30)}H${n(gx + gw * 0.88)}V${n(gTop)}Z" fill="${giant}"/>`;
  if (day) s += glassFace(gx, gTop, gw, base - gTop, k.near);
  // Sparse windows low down, where the text has usually ended.
  s += `<rect x="${n(gx + 8)}" y="${n(H * 0.62)}" width="${n(gw - 16)}" height="${n(base - H * 0.62)}" fill="${sets.near[0]}" opacity="${n3(Math.max(0.12, k.lit) * 0.5)}"/>`;
  const gColors = ["#9a6bff", "#2ee6f6"];
  for (const [i, f] of [0.02, 0.05, 0.95, 0.98].entries()) lights += strip(gx + gw * f, gTop + 2, base, gColors[i % 2]!, k.neon * 0.9, i === 0 || i === 3 ? 1.4 : 0.8);
  lights += band(gx, gTop + 4, gw, "#2ee6f6", k.neon * 0.9);
  // A slim mast on the far left, in the margin: one long line of white light, with glowing nodes on it.
  const mx = 22;
  s += `<rect x="${n(mx - 16)}" y="${n(H * 0.02)}" width="32" height="${n(base - H * 0.02)}" fill="${lin(mx - 16, 0, mx + 16, 0, [[0, tint(k.near, k.edge, 0.2), 1], [0.5, k.near, 1], [1, tint(k.near, "#000000", 0.5), 1]])}"/>`;
  lights += strip(mx, H * 0.02, base, "#eaf2ff", Math.max(0.35, k.neon), 2);
  for (const f of [0.22, 0.5]) {
    const y = H * f;
    lights += `<circle cx="${n(mx)}" cy="${n(y)}" r="16" fill="${radial(mx, y, 16, [[0, "#eaf2ff", 0.35 * k.neon], [1, "#eaf2ff", 0]])}"/><circle cx="${n(mx)}" cy="${n(y)}" r="4.5" stroke="#eaf2ff" stroke-width="1.6" opacity="${n3(Math.max(0.4, k.neon))}"/><circle cx="${n(mx)}" cy="${n(y)}" r="1.6" fill="#ffffff"/>`;
  }

  // The mural tower beside the words: a great screen of a made-up picture, a hex net above it.
  const mw = Math.min(130, Math.max(80, (rail ? tx - 70 : W) - wordsEnd));
  const mX = Math.min(wordsEnd + 10, tx - 70 - mw);
  if (mX > W * 0.45) {
    const mTop = H * 0.1;
    s += `<rect x="${n(mX)}" y="${n(mTop)}" width="${n(mw)}" height="${n(base - mTop)}" fill="${lin(mX, 0, mX + mw, 0, [[0, tint(k.near, k.edge, 0.15), 1], [1, tint(k.near, "#000000", 0.3), 1]])}"/>`;
    if (day) s += glassFace(mX, mTop, mw, base - mTop, k.near);
    ads += mural(Math.floor(W / 7) % 3, mX + 6, mTop + 70, mw - 12, Math.min(base - mTop - 140, (mw - 12) * 2.2), r);
    ads += `<rect x="${n(mX + 6)}" y="${n(mTop + 8)}" width="${n(mw - 12)}" height="56" fill="${pattern(15, 8.7, `<path d="M3.8 0H11.2L15 4.3L11.2 8.7H3.8L0 4.3Z" stroke="#c04aff" stroke-width="1.1" fill="none"/>`)}" opacity="0.9"/>`;
    s += `<rect x="${n(mX + 6)}" y="${n(base - 60)}" width="${n(mw - 12)}" height="56" fill="${sets.near[1]}" opacity="${n3(Math.max(0.15, k.lit) * 0.8)}"/>`;
    lights += strip(mX + 1, mTop, base, "#9a6bff", k.neon * 0.9, 1.2) + strip(mX + mw - 1, mTop, base, "#9a6bff", k.neon * 0.9, 1.2);
  }
  // Billboards hung off the towers, turned a little.
  for (const t of towers.filter((t) => t.x > Math.max(wordsEnd, mX + mw + 30) && Math.abs(t.x + t.w / 2 - tx) > 60).slice(0, 2)) {
    const bw = 44 + r() * 20;
    const y = t.top + 50 + r() * 120;
    const g = lin(0, y, 0, y + 26, [[0, pick(NEON), 0.95], [1, pick(NEON), 0.95]]);
    ads += `<g transform="rotate(${n(-6 + r() * 12)} ${n(t.x)} ${n(y)})"><rect x="${n(t.x - bw * 0.4)}" y="${n(y)}" width="${n(bw)}" height="26" rx="2" fill="${g}"/>${glyphs(t.x - bw * 0.4 + 5, y + 7, bw - 10, 2, "#ffffff", r)}</g>`;
  }
  s += `<g${c.p.light}>${lights}</g>`;
  s += `<g${c.p.light} opacity="${n3(k.screens)}">${ads}</g>`;

  // ---- the ringed tower ----
  s += ringTower(c, tx, Math.max(40, H * 0.1), base, k);

  // ---- sky traffic: streaks of light along the lanes ----
  let traffic = "";
  for (const lane of [0.27, 0.42, 0.56]) {
    const y = H * lane;
    for (let x = r() * 60; x < W; x += 40 + r() * 110) {
      const len = 8 + r() * 18;
      const going = r() < 0.5;
      traffic += `<rect x="${n(x)}" y="${n(y + (going ? 0 : 4))}" width="${n(len)}" height="1.6" rx="0.8" fill="${lin(x, 0, x + len, 0, going ? [[0, "#ffffff", 0], [1, "#f4f8ff", 0.9]] : [[0, "#ff3a4a", 0.9], [1, "#ff3a4a", 0]])}"/>`;
    }
  }
  s += day ? `<g opacity="0.45">${traffic.replace(/#f4f8ff|#ff3a4a/g, "#20263a")}</g>` : `<g${c.p.light}>${traffic}</g>`;

  // ---- the front: low blocks and the waterfront ----
  for (let x = -10; x < W; ) {
    const w = 30 + r() * 60;
    const top = base - 22 - r() * 50;
    if (Math.abs(x + w / 2 - tx) < 40) {
      x += w;
      continue;
    }
    s += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(base - top)}" fill="${k.near}"/>`;
    s += `<rect x="${n(x + 2)}" y="${n(top + 4)}" width="${n(w - 4)}" height="${n(base - top - 6)}" fill="${pick(sets.near)}" opacity="${n3(Math.max(0.15, k.lit) * 0.9)}"/>`;
    if (snow) s += `<rect x="${n(x)}" y="${n(top - 1.5)}" width="${n(w)}" height="2" fill="#eef2fa" opacity="0.85"/>`;
    x += w + r() * 4;
  }
  // The water, with the city's lights drawn down it in broken streaks.
  s += `<rect x="0" y="${n(base)}" width="${n(W)}" height="${n(H - base)}" fill="${lin(0, base, 0, H, [[0, tint(k.near, k.glow, 0.3), 1], [1, k.near, 1]])}"/>`;
  let shine = "";
  for (let x = 4; x < W; x += 6 + r() * 14) {
    const color = r() < 0.5 ? pick(WARM) : pick(NEON);
    for (let y = base + 3; y < H - 2; y += 4 + r() * 5) if (r() < 0.6) shine += `<rect x="${n(x + (r() - 0.5) * 3)}" y="${n(y)}" width="${n(2 + r() * 6)}" height="1" fill="${color}" opacity="${n3((0.25 + r() * 0.4) * Math.max(0.2, k.lit))}"/>`;
  }
  s += `<g${c.p.light}>${shine}</g>`;
  let lamps = "";
  for (let x = 8; x < W; x += 26) lamps += `<circle cx="${n(x)}" cy="${n(base - 1.5)}" r="1.3" fill="#ffd89a"/>`;
  s += `<g${c.p.light} opacity="${n3(k.neon)}">${lamps}</g>`;
  return s;
}

/** A great screen of a made-up picture: a koi in deep water, a jellyfish, or a ringed planet. */
function mural(kind: number, x: number, y: number, w: number, h: number, r: () => number): string {
  const cx = x + w / 2;
  let s = `<rect x="${n(x - 6)}" y="${n(y - 6)}" width="${n(w + 12)}" height="${n(h + 12)}" fill="${radial(cx, y + h / 2, Math.max(w, h) * 0.7, [[0, "#c04aff", 0.35], [1, "#c04aff", 0]])}"/>`;
  if (kind === 0) {
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(0, y, 0, y + h, [[0, "#0a1440", 1], [1, "#2a0a4a", 1]])}"/>`;
    for (let i = 0; i < 7; i++) s += `<circle cx="${n(x + r() * w)}" cy="${n(y + r() * h)}" r="${n(2 + r() * 5)}" stroke="#6ad8ff" stroke-width="0.8" opacity="0.6"/>`;
    // The koi, head up, its tail curling.
    const fy = y + h * 0.3;
    const L = Math.min(h * 0.55, w * 1.3);
    s += `<path d="M${n(cx)} ${n(fy)}C${n(cx + w * 0.3)} ${n(fy + L * 0.15)} ${n(cx + w * 0.22)} ${n(fy + L * 0.6)} ${n(cx)} ${n(fy + L * 0.78)}C${n(cx - w * 0.22)} ${n(fy + L * 0.6)} ${n(cx - w * 0.3)} ${n(fy + L * 0.15)} ${n(cx)} ${n(fy)}Z" fill="${lin(0, fy, 0, fy + L, [[0, "#ff8a3a", 1], [1, "#ff3a5a", 1]])}"/>`;
    s += `<path d="M${n(cx)} ${n(fy + L * 0.74)}Q${n(cx + w * 0.32)} ${n(fy + L * 0.95)} ${n(cx + w * 0.1)} ${n(fy + L * 1.08)}Q${n(cx)} ${n(fy + L * 0.92)} ${n(cx - w * 0.14)} ${n(fy + L * 1.04)}Q${n(cx - w * 0.2)} ${n(fy + L * 0.9)} ${n(cx)} ${n(fy + L * 0.74)}Z" fill="#ff5a7a" opacity="0.9"/>`;
    s += `<circle cx="${n(cx - w * 0.05)}" cy="${n(fy + L * 0.3)}" r="${n(w * 0.08)}" fill="#fff4e8"/><circle cx="${n(cx + w * 0.06)}" cy="${n(fy + L * 0.5)}" r="${n(w * 0.06)}" fill="#fff4e8"/>`;
    s += `<circle cx="${n(cx - w * 0.07)}" cy="${n(fy + L * 0.1)}" r="1.6" fill="#140a28"/><circle cx="${n(cx + w * 0.07)}" cy="${n(fy + L * 0.1)}" r="1.6" fill="#140a28"/>`;
  } else if (kind === 1) {
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(0, y, 0, y + h, [[0, "#1a0630", 1], [1, "#06142a", 1]])}"/>`;
    const dy = y + h * 0.28;
    const R = w * 0.36;
    for (let i = 0; i < 7; i++) {
      const sx = cx - R * 0.8 + (i * R * 1.6) / 6;
      s += `<path d="M${n(sx)} ${n(dy)}Q${n(sx + (i % 2 ? 8 : -8))} ${n(dy + h * 0.25)} ${n(sx)} ${n(dy + h * 0.45)}T${n(sx)} ${n(dy + h * 0.66)}" stroke="${i % 2 ? "#ff6ad0" : "#6ae6ff"}" stroke-width="1.6" opacity="0.85"/>`;
    }
    s += `<path d="M${n(cx - R)} ${n(dy)}A${n(R)} ${n(R * 0.85)} 0 0 1 ${n(cx + R)} ${n(dy)}Q${n(cx)} ${n(dy + R * 0.3)} ${n(cx - R)} ${n(dy)}Z" fill="${radial(cx, dy - R * 0.4, R * 1.2, [[0, "#ffe0ff", 1], [0.5, "#ff6ad0", 0.95], [1, "#8a2aff", 0.9]])}"/>`;
  } else {
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(0, y, 0, y + h, [[0, "#04121e", 1], [1, "#1a0a30", 1]])}"/>`;
    for (let i = 0; i < 18; i++) s += `<circle cx="${n(x + r() * w)}" cy="${n(y + r() * h)}" r="0.7" fill="#ffffff" opacity="0.8"/>`;
    const py = y + h * 0.4;
    const R = w * 0.3;
    s += `<path d="M${n(cx - R * 1.7)} ${n(py)}A${n(R * 1.7)} ${n(R * 0.45)} -15 0 1 ${n(cx + R * 1.7)} ${n(py)}" stroke="#ffb347" stroke-width="2.4" opacity="0.8"/>`;
    s += `<circle cx="${n(cx)}" cy="${n(py)}" r="${n(R)}" fill="${radial(cx - R * 0.4, py - R * 0.4, R * 1.6, [[0, "#6affd8", 1], [0.6, "#2a7aff", 1], [1, "#2a0a6a", 1]])}"/>`;
    s += `<path d="M${n(cx - R * 1.7)} ${n(py)}A${n(R * 1.7)} ${n(R * 0.45)} -15 0 0 ${n(cx + R * 1.7)} ${n(py)}" stroke="#ffb347" stroke-width="2.4"/>`;
  }
  // Made-up letters along its foot, and scan lines over it.
  s += `<rect x="${n(x)}" y="${n(y + h - 26)}" width="${n(w)}" height="26" fill="#ff3fa0" opacity="0.9"/>` + glyphs(x + 6, y + h - 20, w - 12, 2, "#140a28", r);
  return s + `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${pattern(4, 3, `<rect width="4" height="1" fill="#000" opacity="0.22"/>`)}"/>`;
}

/** Made-up letters: rows of short bars, like a line of writing nobody can read. */
function glyphs(x: number, y: number, w: number, rows: number, color: string, r: () => number): string {
  let s = "";
  for (let row = 0; row < rows; row++)
    for (let gx = x; gx < x + w - 3; ) {
      const gw = 2 + r() * 5;
      if (r() < 0.85) s += `<rect x="${n(gx)}" y="${n(y + row * 7)}" width="${n(Math.min(gw, x + w - gx))}" height="4" fill="${color}" opacity="0.9"/>`;
      gx += gw + 1.5;
    }
  return s;
}

/** A great screen on a tower's face: a hex net, a target, lines of letters or a sound wave, in two colours. */
function screen(kind: number, x: number, y: number, w: number, h: number, a: string, b: string, r: () => number): string {
  let s = `<rect x="${n(x - 4)}" y="${n(y - 4)}" width="${n(w + 8)}" height="${n(h + 8)}" fill="${a}" opacity="0.14"/>`;
  s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${lin(x, y, x + w, y + h, [[0, "#140a28", 1], [1, "#2a0c3a", 1]])}"/>`;
  if (kind === 0) {
    const cell = Math.max(10, w / 5);
    const hexes = pattern(cell * 1.5, cell * 0.866, `<path d="M${n(cell * 0.25)} 0H${n(cell * 0.75)}L${n(cell)} ${n(cell * 0.433)}L${n(cell * 0.75)} ${n(cell * 0.866)}H${n(cell * 0.25)}L0 ${n(cell * 0.433)}Z" stroke="${a}" stroke-width="1.4" fill="none"/>`);
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${hexes}" opacity="0.85"/>`;
    s += `<rect x="${n(x)}" y="${n(y + h * 0.55)}" width="${n(w)}" height="${n(h * 0.45)}" fill="${lin(0, y + h * 0.55, 0, y + h, [[0, b, 0], [1, b, 0.8]])}"/>`;
  } else if (kind === 1) {
    const cx = x + w / 2;
    const cy = y + h * 0.42;
    const R = Math.min(w, h) * 0.38;
    for (let i = 0; i < 4; i++) s += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R * (1 - i * 0.22))}" stroke="${i % 2 ? b : a}" stroke-width="${n(R * 0.1)}"/>`;
    s += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R * 0.18)}" fill="${b}"/>`;
    s += glyphs(x + 6, y + h * 0.78, w - 12, 2, "#ffffff", r);
  } else if (kind === 2) {
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h * 0.3)}" fill="${a}" opacity="0.9"/>`;
    s += glyphs(x + 6, y + 8, w - 12, 2, "#140a28", r);
    s += glyphs(x + 6, y + h * 0.38, w - 12, Math.max(2, Math.floor((h * 0.55) / 7)), b, r);
  } else {
    const bars = 12;
    for (let i = 0; i < bars; i++) {
      const bh = h * (0.15 + r() * 0.7);
      s += `<rect x="${n(x + 4 + (i * (w - 8)) / bars)}" y="${n(y + h - 6 - bh)}" width="${n((w - 8) / bars - 2)}" height="${n(bh)}" fill="${lin(0, y + h - bh, 0, y + h, [[0, a, 1], [1, b, 1]])}"/>`;
    }
  }
  // Scan lines over it.
  return s + `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${pattern(4, 3, `<rect width="4" height="1" fill="#000" opacity="0.25"/>`)}"/>`;
}

/** The tower with the ring of light, standing at x from `top` (its aerial's tip) to `base`. */
function ringTower(c: Ctx, x: number, top: number, base: number, k: (typeof CITY)[DayPart]): string {
  const on = signsOn(c.part);
  const sw = 50;
  const drum = top + 58;
  const ringY = drum + 18;
  const shaftTop = drum + 62;
  const metal = (x0: number, x1: number) => lin(x0, 0, x1, 0, [[0, toHex(mix(hex(k.mid), hex(k.edge), 0.45)), 1], [0.45, k.mid, 1], [1, toHex(mix(hex(k.mid), hex("#000000"), 0.4)), 1]]);
  const ringColor = on ? "#2ee6f6" : "#b8c6d8";
  let s = "";
  // Aerial and dome.
  s += `<rect x="${n(x - 1)}" y="${n(top)}" width="2" height="${n(drum - top - 14)}" fill="${metal(x - 1, x + 1)}"/>`;
  s += beacon(c, `<circle cx="${n(x)}" cy="${n(top + 2)}" r="2.4" fill="#ff3a4a"/><circle cx="${n(x)}" cy="${n(top + 2)}" r="7" fill="#ff3a4a" opacity="0.25"/>`, 1.6, 0);
  s += `<path d="M${n(x - 18)} ${n(drum)}Q${n(x - 17)} ${n(drum - 22)} ${n(x)} ${n(drum - 24)}Q${n(x + 17)} ${n(drum - 22)} ${n(x + 18)} ${n(drum)}Z" fill="${metal(x - 18, x + 18)}"/>`;
  // The back of the ring, the drum, the front of the ring.
  const ring = (front: boolean) => {
    const d = front ? `M${n(x - 52)} ${n(ringY)}A52 13 0 0 0 ${n(x + 52)} ${n(ringY)}` : `M${n(x - 52)} ${n(ringY)}A52 13 0 0 1 ${n(x + 52)} ${n(ringY)}`;
    return `<path d="${d}" stroke="${ringColor}" stroke-width="12" opacity="${on ? 0.18 : 0.1}"/><path d="${d}" stroke="${ringColor}" stroke-width="4" opacity="${on ? 0.95 : 0.7}"/><path d="${d}" stroke="#ffffff" stroke-width="1.2" opacity="${on ? 0.9 : 0.4}"/>`;
  };
  s += `<g${on ? c.p.light : ""}>${ring(false)}</g>`;
  s += `<rect x="${n(x - 22)}" y="${n(drum)}" width="44" height="40" rx="4" fill="${metal(x - 22, x + 22)}"/>`;
  if (on) s += `<g${c.p.light}>${[8, 16, 24, 32].map((dy) => `<rect x="${n(x - 18)}" y="${n(drum + dy)}" width="36" height="2" fill="#bfe8ff" opacity="0.7"/>`).join("")}</g>`;
  s += `<g${on ? c.p.light : ""}>${ring(true)}</g>`;
  // The neck and the shoulders, then the shaft to the ground.
  s += `<path d="M${n(x - 12)} ${n(drum + 40)}L${n(x - 14)} ${n(shaftTop - 10)}H${n(x + 14)}L${n(x + 12)} ${n(drum + 40)}Z" fill="${metal(x - 14, x + 14)}"/>`;
  s += `<path d="M${n(x - sw / 2 - 6)} ${n(shaftTop)}L${n(x - 14)} ${n(shaftTop - 12)}H${n(x + 14)}L${n(x + sw / 2 + 6)} ${n(shaftTop)}Z" fill="${metal(x - sw / 2, x + sw / 2)}"/>`;
  s += `<rect x="${n(x - sw / 2)}" y="${n(shaftTop)}" width="${sw}" height="${n(base - shaftTop)}" fill="${metal(x - sw / 2, x + sw / 2)}"/>`;
  s += `<path d="M${n(x - sw / 2 + 4)} ${n(base)}L${n(x + sw / 2 - 4)} ${n(shaftTop + 40)}V${n(shaftTop + 90)}L${n(x - sw / 2 + 4)} ${n(base - 0)}Z" fill="#ffffff" opacity="0.05"/>`;
  let strips = "";
  for (const dx of [-sw / 2 + 3, -8, 8, sw / 2 - 3]) strips += `<rect x="${n(x + dx - 0.7)}" y="${n(shaftTop + 4)}" width="1.4" height="${n(base - shaftTop - 4)}" fill="${on ? "#2ee6f6" : "#9aa8bc"}" opacity="${on ? 0.8 : 0.4}"/>`;
  if (on) for (let y = shaftTop + 14; y < base - 10; y += 22) strips += `<rect x="${n(x - sw / 2 + 6)}" y="${n(y)}" width="${sw - 12}" height="2" fill="#ffd89a" opacity="${n3(0.25 + ((y * 7) % 5) / 10)}"/>`;
  s += `<g${on ? c.p.light : ""}>${strips}</g>`;
  if (on) s += beacon(c, `<circle cx="${n(x - sw / 2 - 4)}" cy="${n(shaftTop - 2)}" r="1.8" fill="#ff3a4a"/><circle cx="${n(x + sw / 2 + 4)}" cy="${n(shaftTop - 2)}" r="1.8" fill="#ff3a4a"/>`, 1.6, 0.8);
  return s;
}

// ---- the little city: the picture in Settings, and the phone's sky card ----------------------

export function cyberpunkCorner(p: Paint): string {
  const c = ctx(p, 31);
  const { part } = c;
  const W = 136;
  const H = 70;
  const gy = 62;
  const on = signsOn(part);
  const night = dark(part);
  const late = part === "midnight";
  const sky = p.look.sky.map(hex);
  const tone = (k: number) => toHex(mix(sky[2]!, hex("#05050c"), k));
  // Towers behind, with lit windows after dark.
  const back = new Pix(W, H);
  const lit = new Pix(W, H);
  const r = rng(12);
  for (let x = 0; x < W; ) {
    const w = 6 + Math.floor(r() * 9);
    const top = 14 + Math.floor(r() * 26);
    back.rect(x, top, w, H - top, tone(0.5)).rect(x, top, 1, H - top, tone(0.42));
    if (on) for (let y = top + 2; y < gy; y += 3) for (let xx = x + 2; xx < x + w - 1; xx += 2) if (hash(xx * 5, y) % 100 < (late ? 12 : night ? 30 : 12)) lit.set(xx, y, hash(xx, y) % 3 ? WARM[2]! : COOL[2]!);
    x += w + (r() < 0.3 ? 2 : 0);
  }
  let s = back.svg(0, 0, c.u) + glow(c, lit, 0, 0, 'opacity="0.8"');
  addLight(c, 36, 13, 20, CYAN[3]!, 0.36);
  addLight(c, 108, 44, 26, WARM[3]!, late ? 0.15 : 0.3);
  s += ring(c, 36, 13, "back", [15, 4.4], [11, 2.4]);
  const t = new Pix(W, H);
  // The tower: antenna, dome, the drum the ring turns round, the shaft down to its lobby.
  const tx = 36;
  t.rect(tx, 0, 1, 7, STEEL[6]!);
  t.shape(tx - 6, 6, tx + 7, 11, (x, y) => ((x + 0.5 - tx - 0.5) / 6.5) ** 2 + ((y + 0.5 - 11) / 5) ** 2 <= 1, shade(STEEL, tx - 6, 6, 13, 5, 0.6, 0.1));
  t.rect(tx - 7, 11, 15, 8, (x, y) => (y === 11 || y === 18 ? STEEL[x < tx ? 6 : 4]! : ramp(GLASS, 0.7 - (x - tx + 7) / 20, x, y)));
  t.rect(tx - 5, 19, 11, 6, (x, y) => (x === tx - 5 ? STEEL[6]! : ramp(GLASS, 0.6 - (x - tx + 5) / 16, x, y)));
  t.rect(tx - 10, 25, 21, gy - 25, (x, y) => (x === tx - 10 ? STEEL[6]! : x === tx + 10 ? STEEL[2]! : ramp(GLASS, 0.45 - (x - tx + 10) / 60 - (y - 25) / 140, x, y)));
  t.rect(tx - 10, gy - 8, 21, 8, (x, y) => (x % 5 === 0 ? STEEL[4]! : ramp(GLASS, 0.36 + (gy - y) / 30, x, y)));
  // The stall: awning, counter, a stool.
  const s0 = 92;
  t.rect(s0, gy - 26, 38, 5, (x, y) => ramp(Math.floor((x - s0) / 4) % 2 ? CREAM : RED, 0.85 - (y - gy + 26) / 8, x, y));
  t.rect(s0 + 2, gy - 21, 34, 11, (x, y) => (late ? (y % 2 ? STEEL[2]! : STEEL[3]!) : ramp(WOOD, 0.4 - (y - gy + 21) / 50, x, y)));
  t.rect(s0, gy - 10, 38, 2, WOOD[4]!).rect(s0 + 1, gy - 8, 36, 8, (x, y) => (x % 4 === 0 ? WOOD[1]! : ramp(WOOD, 0.5 - (y - gy + 8) / 20, x, y)));
  // The street.
  t.rect(0, gy, W, 3, (x, y) => (x % 9 === 0 ? CONCRETE[2]! : ramp(CONCRETE, 0.5 - (y - gy) * 0.08, x, y)));
  t.rect(0, gy + 3, W, 1, CONCRETE[6]!).rect(0, gy + 4, W, H - gy - 4, ASPHALT[2]!);
  festive(c, t, s0 + 30, gy - 10);
  if (p.look.snow) t.snow("#e8eef8", 2, 4);
  s += out(c, t);
  // Light: the lobby, the crown's floors, the stall's lamp.
  const g = new Pix(W, H);
  if (on || part === "morning") g.rect(tx - 9, gy - 7, 19, 7, (x, y) => (x % 5 === 0 ? WARM[1]! : ramp(WARM, 0.5 - (y - gy + 7) / 20, x, y)));
  if (on) for (const y of [13, 16]) for (let x = tx - 6; x <= tx + 6; x++) if (hash(x >> 1, y) % 3) g.set(x, y, COOL[3]!);
  if (on && !late) g.rect(s0 + 3, gy - 20, 32, 1, WARM[4]!);
  s += glow(c, g);
  s += ring(c, 36, 13, "front", [15, 4.4], [11, 2.4]);
  s += neon(c, lettering([2, 6]), PINK, s0 + 8, gy - 34);
  // The cast, small: the cook behind the counter (not in the small hours), the cat on the awning.
  if (!late) {
    const cookSmall = grid(["..hhh..", ".hsssh.", "..sss..", ".wwwww.", "wwnnnww", "wwnnnww"], { h: HAIR[2]!, s: SKIN[2]!, w: SHIRT[2]!, n: NAVY[2]! });
    s += lamplit(c, cookSmall.outline(INK), s0 + 15, gy - 17);
  }
  const cat = robotCat(late ? "sleep" : "sit");
  s += out(c, cat, s0 + 22, gy - 39) + glow(c, catEyes(late ? "sleep" : "sit", on), s0 + 22, gy - 39);
  return s;
}

// ---- the street along the bottom of the page --------------------------------------------------

/** A passer-by walking to the right: coat colour, a hood or not, an umbrella in the rain. Two steps. 12 x 26. */
function walker(coat: readonly string[], hood: boolean, step: 0 | 1, umbrella: boolean): Pix {
  const w = new Pix(12, 26);
  const y0 = 8;
  // Legs.
  if (step) w.line(5, y0 + 11, 3, y0 + 17, 1.6, NAVY[1]!).line(7, y0 + 11, 9, y0 + 17, 1.6, NAVY[2]!);
  else w.rect(5, y0 + 11, 2, 7, NAVY[1]!).rect(7, y0 + 11, 1, 7, NAVY[2]!);
  w.rect(step ? 2 : 4, y0 + 17, 3, 1, HAIR[1]!).rect(step ? 8 : 7, y0 + 17, 3, 1, HAIR[2]!);
  // Coat.
  w.poly(
    [
      [3, y0 + 13],
      [4, y0 + 4],
      [6, y0 + 3],
      [8, y0 + 4],
      [9, y0 + 13],
    ],
    (x, y) => ramp(coat, 0.8 - (y - y0) / 26 - (x - 3) / 20, x, y),
  );
  // An arm swinging, or holding the umbrella up.
  if (umbrella) w.line(8, y0 + 5, 9, y0 + 1, 1.4, coat[1]!).rect(9, y0 - 6, 1, 7, STEEL[5]!);
  else w.line(5, y0 + 5, step ? 3 : 7, y0 + 10, 1.4, coat[1]!);
  // Head.
  w.rect(5, y0, 3, 3, SKIN[2]!).set(7, y0 + 1, INK);
  if (hood) w.rect(4, y0 - 1, 4, 2, coat[2]!).rect(4, y0, 1, 3, coat[2]!);
  else w.rect(5, y0 - 1, 3, 1, HAIR[2]!).set(4, y0, HAIR[2]!);
  if (umbrella) w.shape(2, y0 - 9, 11, y0 - 5, (x, y) => ((x + 0.5 - 7) / 5) ** 2 + ((y + 0.5 - (y0 - 5)) / 4) ** 2 <= 1, (x, y) => ramp(GLASS, 0.6 - (y - y0 + 9) / 8 - (x - 2) / 30, x, y));
  return w.outline(INK);
}

/** The rim of an umbrella with lights in it (the city's kind), lit after dark. */
function umbrellaGlow(pal: readonly string[]): Pix {
  const g = new Pix(12, 26);
  for (let x = 2; x < 12; x++) g.set(x, 4, x % 2 ? pal[3]! : pal[4]!);
  g.rect(9, 5, 1, 7, pal[3]!);
  return g;
}

/** A street lamp: a pole with an arm over the sidewalk (to the right), 22 tall. */
function streetLamp(px: Pix, x: number, gy: number) {
  px.rect(x, gy - 22, 1, 22, STEEL[6]!).rect(x + 1, gy - 22, 1, 22, STEEL[3]!);
  px.rect(x, gy - 22, 8, 1, STEEL[5]!).rect(x + 5, gy - 21, 5, 2, STEEL[3]!);
  px.rect(x - 1, gy - 2, 4, 2, STEEL[2]!);
}

export function cyberpunkFloor(p: Paint, width: number): string {
  const c = ctx(p, 37);
  const { part } = c;
  const FW = Math.round(width / c.u);
  const FH = 32;
  const gy = FH - 10;
  const on = signsOn(part);
  const late = part === "midnight";
  // The right side of the page belongs to the rail: its stall stands on the same street.
  const room = Math.max(0, FW - 170);
  const lamps: number[] = [];
  for (let x = 36; x < room - 12; x += 132) lamps.push(x);
  for (const x of lamps) addLight(c, x + 7, gy - 18, 22, late ? COOL[3]! : WARM[3]!, 0.34);
  const px = new Pix(FW, FH);
  px.rect(0, gy, FW, 4, (x, y) => ((x + (y - gy > 1 ? 5 : 0)) % 11 === 0 ? CONCRETE[2]! : ramp(CONCRETE, 0.5 - (y - gy) * 0.06, x, y)));
  px.rect(0, gy + 4, FW, 1, CONCRETE[6]!).rect(0, gy + 5, FW, FH - gy - 5, (x, y) => (y === gy + 7 && x % 12 < 6 ? CONCRETE[5]! : ASPHALT[2]!));
  for (const x of lamps) streetLamp(px, x, gy);
  // A manhole steaming, a bin, a hydrant, between the lamps.
  const props: number[] = [];
  for (let x = 96; x < room - 20; x += 132) props.push(x);
  props.forEach((x, i) => {
    if (i % 3 === 0) px.rect(x, gy + 1, 7, 2, (_x, y) => (y === gy + 1 ? STEEL[2]! : STEEL[1]!));
    else if (i % 3 === 1) px.rect(x, gy - 8, 6, 8, (xx) => (xx === x ? STEEL[5]! : STEEL[3]!)).rect(x - 1, gy - 9, 8, 1, STEEL[6]!);
    else px.rect(x, gy - 6, 3, 6, RED[2]!).rect(x - 1, gy - 4, 5, 1, RED[1]!).set(x + 1, gy - 7, RED[3]!);
  });
  if (room > 80) festive(c, px, Math.round(room * 0.42), gy + 1);
  if (p.look.snow) px.snow("#e8eef8", 2, 6);
  let s = out(c, px);
  // The lamps' light.
  if (on) {
    const g = new Pix(FW, FH);
    for (const x of lamps) {
      g.rect(x + 5, gy - 19, 5, 1, late ? COOL[4]! : WARM[5]!);
      // A cone of light down to the sidewalk.
      for (let y = gy - 18; y < gy; y++) {
        const half = 1 + (y - gy + 18) / 3.4;
        for (let xx = Math.floor(x + 7.5 - half); xx <= x + 7.5 + half; xx++) if (threshold(xx, y) < 0.22) g.set(xx, y, late ? COOL[2]! : WARM[2]!);
      }
    }
    s += `<g${c.p.light}>${glow(c, g, 0, 0, 'opacity="0.75"')}</g>`;
  }
  // Steam from the manholes.
  if (c.animated)
    props.forEach((x, i) => {
      if (i % 3 !== 0) return;
      for (let k = 0; k < 3; k++) {
        const puff = new Pix(4, 3).rect(1, 0, 2, 1, STEAM[2]!).rect(0, 1, 4, 1, STEAM[1]!).rect(1, 2, 2, 1, STEAM[0]!);
        s += drift(c, out(c, puff, x + 1 + k, gy - 2), (k - 1) * 3 * c.u, -16 * c.u, 3.4, k * 1.13, "smoke");
      }
    });
  // Passers-by, walking both ways along the room left of the stall (few in the small hours).
  if (room > 60) {
    const rain = p.look.rain;
    const people = [
      { coat: NAVY, hood: true, dir: 1, glowPal: CYAN },
      { coat: TEAL, hood: false, dir: -1, glowPal: PINK },
      { coat: RED, hood: false, dir: 1, glowPal: AMBER },
      { coat: CONCRETE, hood: true, dir: -1, glowPal: VIOLET },
    ].slice(0, late ? 1 : room < 220 ? 2 : 4);
    people.forEach((who, i) => {
      const pics = [walker(who.coat, who.hood, 0, rain), walker(who.coat, who.hood, 1, rain)];
      const mirrored = who.dir === 1 ? pics : pics.map((pic) => new Pix(pic.w, pic.h).stamp(pic, 0, 0, true));
      const x0 = who.dir === 1 ? -12 : room;
      const speed = 9 + (i % 2) * 3; // art pixels a second
      const dx = (room + 12) * who.dir;
      const period = Math.abs(dx) / speed;
      let body = frames(c, mirrored, x0, gy - 26 + 1, 0.6, i * 0.17);
      if (rain && on) {
        const glowPic = umbrellaGlow(who.glowPal);
        const g = who.dir === 1 ? glowPic : new Pix(glowPic.w, glowPic.h).stamp(glowPic, 0, 0, true);
        body += glow(c, g, x0, gy - 26 + 1);
      }
      if (!c.animated) {
        // Still: stand them along the sidewalk instead.
        const at = Math.round(((i + 0.5) / people.length) * room) - x0;
        s += `<g transform="translate(${at * c.u} 0)">${body}</g>`;
        return;
      }
      s += `<g${c.p.move("px-walk", undefined, (period * (i * 0.37 + 0.11)) % period, period, `--dx:${dx * c.u}px;--n:${Math.abs(dx)}`)}>${body}</g>`;
    });
  }
  // Rain: puddles holding the lights.
  if (p.look.rain) {
    const wet = new Pix(FW, FH);
    for (let x = 20; x < room; x += 70) {
      const w = 8 + (hash(x, 3) % 8);
      for (let i = 0; i < w; i++) {
        const tint = on ? [PINK, AMBER, CYAN, WARM][(x + i) % 4]![(i % 3) + 1]! : GLASS[6]!;
        wet.set(x + i, gy + 1, i === 0 || i === w - 1 ? CONCRETE[1]! : tint).set(x + i + 1, gy + 2, i < w - 2 ? (on ? tint : GLASS[5]!) : null);
      }
    }
    s += on ? glow(c, wet, 0, 0, 'opacity="0.8"') : out(c, wet);
  }
  return s;
}

// ---- over the window: cables with lanterns and signs ------------------------------------------

export function cyberpunkOverhead(p: Paint, width: number): string {
  const c = ctx(p, 61);
  const { part } = c;
  const OW = Math.round(width / c.u);
  const OH = 48;
  const on = signsOn(part);
  const late = part === "midnight";
  // A cable sagging across from the left, stopping short of the sun's corner; another higher up.
  // (Nothing hangs lower than the lanterns: signs here reached down over the page's top bar.)
  const end = Math.max(60, OW - 70);
  const sag = (x: number, y0: number, depth: number, span: number) => {
    const t = (x % span) / span;
    return Math.round(y0 + depth * 4 * t * (1 - t));
  };
  const px = new Pix(OW, OH);
  for (let x = 0; x < end; x++) px.set(x, sag(x, 2, 14, 180), HAIR[1]!).set(x, sag(x + 60, 0, 8, 150), HAIR[2]!);
  // Lanterns along the low cable, clear of the sidebar.
  const lanterns: [number, number][] = [];
  for (let x = 150; x < end - 8; x += 22) lanterns.push([x, sag(x, 2, 14, 180)]);
  const lamps = new Pix(OW, OH);
  for (const [x, y] of lanterns) lantern(lamps, x - 2, y);
  let s = out(c, px) + out(c, lamps);
  if (on) {
    const g = new Pix(OW, OH);
    lanterns.forEach(([x, y], i) => {
      if (late && i % 3) return;
      g.ellipse(x + 0.5, y + 4, 2, 1.8, i % 4 === 1 ? AMBER[4]! : RED[4]!);
    });
    s += `<g${c.p.light}>${glow(c, g)}</g>`;
  }
  return s;
}

// ---- the sidebar's crest: sky lanes over the roof ---------------------------------------------

export function cyberpunkCrest(p: Paint): string {
  const c = ctx(p, 41);
  return lane(c, 136, 9, 34, 1, 7, "#3c4252", 5) + lane(c, 136, 15, 41, -1, 9, "#2e3340", 6);
}

// ---- on top of a dialog: the robot cat ---------------------------------------------------------

export function cyberpunkPerch(p: Paint): string {
  const c = ctx(p, 51);
  const W = 60;
  const H = 22;
  const { part } = c;
  const on = signsOn(part);
  const late = part === "midnight";
  const x = Math.round(W / 2 - 8);
  const y = H - 13;
  const pics = late ? [robotCat("sleep")] : [robotCat("sit"), robotCat("tail")];
  const eyes = late ? [catEyes("sleep", on)] : [catEyes("sit", on), catEyes("tail", on)];
  let s = `<g${p.actor("cat", [(x + 7) * c.u, (y + 7) * c.u])}>${frames(c, pics, x, y, 3.2)}${frames(c, eyes, x, y, 3.2, 0, false)}</g>`;
  if (late && c.animated)
    for (let i = 0; i < 3; i++) {
      const z = grid(["###", "..#", ".#.", "###"], { "#": COOL[4]! });
      s += drift(c, glow(c, z, x + 10, y + 2), (5 + i * 2) * c.u, -(9 + i * 3) * c.u, 3.6, i * 1.2, "zzz");
    }
  return s;
}

// ---- rain and snow over the window -------------------------------------------------------------

/** The Medieval theme's falling sheets (whole pixels, one tile a loop), with the city's light in the rain. */
function citySheets(c: Ctx, w: number, h: number): string {
  const { rain, snow, storm } = c.p.look;
  if (!rain && !snow) return "";
  const u = c.u;
  const { part } = c;
  const on = signsOn(part);
  const [drop, head] = part === "midnight" ? ["#4a5068", "#7a86a8"] : part === "night" ? ["#4a5a88", "#86a0d8"] : part === "golden" ? ["#9a8490", "#e6c8c0"] : ["#8fa6c8", "#c8d6ee"];
  const [flake, soft] = part === "midnight" ? ["#b4b4c4", "#84849a"] : part === "night" ? ["#e4eaf6", "#a4b0d0"] : ["#ffffff", "#d4deee"];
  let s = "";
  for (const near of [false, true]) {
    const r = rng(near ? 5 : 9);
    // Snow drifts a pixel across for every two down; rain falls straight (its tile is still 120 wide, like the Medieval sheets).
    const [sx, sy, n] = snow ? [1, 2, 120] : near ? [0, 10, 40] : [0, 7, 60];
    const tw = snow ? sx * n : 120;
    const th = sy * n;
    const tile = new Pix(tw, th);
    const [cols, rowsOf] = snow ? (near ? [3, 6] : [5, 6]) : storm ? (near ? [5, 8] : [7, 9]) : near ? [4, 5] : [6, 6];
    const cw = tw / cols;
    const ch = th / rowsOf;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rowsOf; j++) {
        const x = Math.floor(i * cw + r() * cw);
        const y = Math.floor(j * ch + r() * ch);
        const at = (dx: number, dy: number, color: string) => tile.set((x + dx + tw) % tw, (y + dy + th) % th, color);
        if (snow) {
          const shape: [number, number, string][] = !near ? [[0, 0, r() < 0.5 ? flake : soft]] : [[0, 0, flake], [1, 0, soft], [0, 1, soft], [1, 1, soft]];
          for (const [dx, dy, color] of shape) at(dx, dy, color);
        } else {
          // Nearly straight down, and after dark some drops carry a sign's colour.
          const len = near ? 7 : 4;
          const tint = on && r() < 0.3 ? [PINK, CYAN, VIOLET][Math.floor(r() * 3)]![near ? 4 : 3]! : head;
          for (let k = 0; k < len; k++) at(Math.floor(k / 6), k, k === len - 1 ? tint : drop);
        }
      }
    const fill = pattern(tw * u, th * u, tile.svg(0, 0, u));
    const sheet = `<rect x="${-tw * u}" y="${-th * u}" width="${(Math.ceil(w / tw) + 1) * tw * u}" height="${(Math.ceil(h / th) + 1) * th * u}" fill="${fill}" shape-rendering="crispEdges" opacity="${near ? 0.8 : 0.45}"/>`;
    if (!c.animated) {
      s += sheet;
      continue;
    }
    const duration = (snow ? (near ? 7.5 : 12) : near ? 0.9 : 1.8) * (storm ? 0.75 : 1);
    s += `<g${c.p.move("px-pour", undefined, 0, duration, `--dx:${sx * n * u}px;--dy:${th * u}px;--n:${n}`)}>${sheet}</g>`;
  }
  return s;
}

export function cyberpunkWeather(p: Paint, width: number, height: number): string {
  const c = ctx(p, 97);
  return citySheets(c, Math.ceil(width / c.u), Math.ceil(height / c.u));
}

/**
 * Traffic in a sky lane: cars spaced `gap` apart, moving `dir` across the whole width, over and
 * over (the lane is one gap wider than the drawing on each side, so the loop is seamless). By day
 * they are dark shapes; after dark, white lights coming and red going.
 */
function lane(c: Ctx, W: number, y: number, gap: number, dir: 1 | -1, period: number, body: string, seed: number): string {
  const on = signsOn(c.part);
  const px = new Pix(W + gap * 2, 3);
  for (let x = 0, i = 0; x < W + gap * 2; x += gap, i++) {
    const at = x + (hash(i % Math.max(1, Math.floor((W + gap * 2) / gap)), seed) % Math.max(1, gap >> 1));
    if (hash(i, seed + 1) % 5 === 0) continue;
    if (on) {
      const head = dir === 1 ? at + 2 : at;
      const tail = dir === 1 ? at : at + 2;
      px.set(head, 1, dir === 1 ? "#fff6dc" : "#ffd8b0").set(tail, 1, RED[3]!).set(at + 1, 1, STEEL[3]!);
      if (threshold(at, y) < 0.5) px.set(head + dir, 1, dir === 1 ? AMBER[2]! : RED[1]!);
    } else {
      px.rect(at, 1, 3, 1, body).set(at + 1, 0, body);
    }
  }
  const art = glow(c, px, -gap, y - 1);
  if (!c.animated) return art;
  return `<g${c.p.move("px-pour", undefined, Math.round(hash(seed, 7) % 100) / 10, period, `--dx:${dir * gap * c.u}px;--dy:0px;--n:${gap}`)}>${art}</g>`;
}

export function cyberpunkBackdrop(p: Paint): string {
  const c = ctx(p, 71, 4);
  const BW = 300;
  const BH = 200;
  const { part } = c;
  const on = signsOn(part);
  const night = dark(part);
  const late = part === "midnight";
  const sky = p.look.sky.map(hex);
  const ink: Rgb = hex("#05050c");
  const tone = (k: number) => toHex(mix(sky[2]!, ink, k));
  const lit = new Pix(BW, BH);
  const px = new Pix(BW, BH);
  const r = rng(4242);
  /** Draws a plane of towers between x0 and x1, tops between `lo` and `hi`. */
  const plane = (lo: number, hi: number, wMin: number, wMax: number, fill: string, edge: string, windows: (x: number, y: number, w: number, top: number) => void) => {
    for (let x = -4; x < BW; ) {
      const w = wMin + Math.floor(r() * (wMax - wMin));
      const top = lo + Math.floor(r() * (hi - lo));
      px.rect(x, top, w, BH - top, fill).rect(x, top, 1, BH - top, edge);
      // Some step in near the top, some carry a mast.
      const kind = r();
      if (kind < 0.3 && w > 7) px.rect(x + 2, top - 6, w - 4, 6, fill).rect(x + 2, top - 6, 1, 6, edge);
      else if (kind < 0.45) px.rect(x + (w >> 1), top - 9, 1, 9, fill);
      else if (kind < 0.55 && w > 9) px.poly([[x, top], [x + w, top], [x + w - 2, top - 4], [x + 2, top - 4]], fill);
      windows(x, top, w, top);
      x += w + (r() < 0.3 ? 1 + Math.floor(r() * 3) : 0);
    }
  };
  const share = late ? 0.16 : night ? 0.36 : part === "golden" ? 0.16 : part === "morning" ? 0.06 : 0;
  const window = (col: string, step: [number, number], size: [number, number], glass?: string) => (x0: number, _y: number, w: number, top: number) => {
    // The glass: faint rows of windows (only as light as the sky lets them be).
    if (glass) for (let y = top + 2; y < BH; y += step[1]) for (let x = x0 + 2; x < x0 + w - 1; x++) if ((x - x0) % step[0] !== 1) px.set(x, y, glass);
    if (!share) return;
    for (let y = top + 3; y < BH; y += step[1])
      for (let x = x0 + 2; x < x0 + w - 1; x += step[0]) if ((hash(x * 7, y * 3) % 1000) / 1000 < share) lit.rect(x, y, size[0], size[1], col);
  };
  plane(30, 96, 8, 20, tone(0.38), tone(0.3), window(late ? WARM[1]! : WARM[2]!, [3, 4], [1, 1], tone(0.33)));
  // A haze between the planes.
  for (let y = 100; y < BH; y++) for (let x = 0; x < BW; x++) if (threshold(x, y) < (y - 100) / 260) px.set(x, y, tone(0.34));
  plane(92, 140, 12, 26, tone(0.6), tone(0.52), window(night ? COOL[2]! : WARM[3]!, [3, 3], [2, 1], tone(0.55)));
  // Sky bridges between some of the middle towers.
  for (const [x, y] of [
    [40, 128],
    [156, 120],
    [238, 132],
  ] as const)
    px.rect(x, y, 26, 2, tone(0.6)).rect(x, y + 2, 26, 1, tone(0.7));
  plane(156, 182, 14, 34, tone(0.84), tone(0.76), () => {});
  // Rooftop things on the near plane: water tanks, aerials, a sign frame.
  for (const x of [22, 96, 170, 252]) {
    const top = (() => {
      for (let y = 0; y < BH; y++) if (px.get(x, y) === tone(0.84) || px.get(x, y) === tone(0.76)) return y;
      return BH;
    })();
    px.rect(x - 3, top - 7, 7, 5, tone(0.84)).rect(x - 2, top - 8, 5, 1, tone(0.84)).rect(x - 3, top - 2, 1, 2, tone(0.84)).rect(x + 3, top - 2, 1, 2, tone(0.84));
    px.rect(x + 9, top - 12, 1, 12, tone(0.84)).rect(x + 7, top - 10, 5, 1, tone(0.84));
  }
  if (p.look.snow) px.snow(toHex(mix(sky[2]!, hex("#e8eef8"), 0.5)), 1, 4);
  // The small hours take the colour out, but not the dark.
  if (late) {
    const grey = new Map<string, string>();
    px.map((col) => {
      let o = grey.get(col);
      if (!o) {
        const [rr, g, b] = hex(col);
        const v = 0.299 * rr + 0.587 * g + 0.114 * b;
        grey.set(col, (o = toHex([v * 0.96, v * 0.97, v * 1.04])));
      }
      return o;
    });
  }
  let out = px.svg(0, 0, c.u);
  out += glow(c, lit, 0, 0, on ? "" : 'opacity="0.7"');
  // Beacons on the tallest towers, and a few screens on the middle plane.
  if (on) {
    const red = new Pix(BW, BH);
    for (let x = 0; x < BW; x++)
      for (let y = 0; y < 60; y++)
        if (px.get(x, y) && !px.get(x, y - 1) && hash(x, 9) % 6 === 0) {
          red.set(x, y - 1, RED[4]!);
          break;
        }
    out += beacon(c, glow(c, red), 3, 0);
  }
  const screens = new Pix(BW, BH);
  const halos = new Pix(BW, BH);
  for (const [x, y, w, h, pal] of [
    [58, 108, 14, 9, PINK],
    [126, 100, 10, 14, CYAN],
    [200, 112, 16, 8, AMBER],
    [268, 104, 12, 10, VIOLET],
    [16, 140, 10, 6, CYAN],
    [160, 146, 12, 6, PINK],
  ] as const) {
    screens.rect(x, y, w, h, (sx2, sy2) => ramp(pal, (on ? 0.72 : 0.46) - ((sy2 - y) / h) * 0.3 + ((sx2 + sy2) % 3 === 0 ? 0.1 : 0), sx2, sy2));
    if (on) halos.ellipse(x + w / 2, y + h / 2, w * 1.3, h * 1.6, (hx, hy) => (threshold(hx, hy) < 0.4 ? pal[1]! : null));
  }
  if (on) out += glow(c, halos, 0, 0, 'opacity="0.5"');
  out += glow(c, screens, 0, 0, on ? "" : 'opacity="0.6"');
  // Traffic: two lanes between the towers, one in front.
  out += lane(c, BW, 84, 23, 1, 9, tone(0.5), 1);
  out += lane(c, BW, 112, 29, -1, 7, tone(0.66), 2);
  out += lane(c, BW, 142, 37, 1, 5, tone(0.8), 3);
  return out;
}

// ---- the street: the noodle stall and its cast (the page's rail) -----------------------------

const SKIN = ["#3e221a", "#6e3e2c", "#9c6248", "#c88c6e", "#e8b896"];
const HAIR = ["#07070b", "#131319", "#22222c", "#363642"];
const PHAIR = ["#4a0e36", "#86205c", "#c4428a", "#e870b2", "#ffa8d6"];
const JACKET = ["#4e3206", "#8c5a0e", "#cc8a18", "#f0b832", "#ffde7a"];
const TEAL = ["#052424", "#0a4242", "#126868", "#1e9494", "#52c8c0"];
const NAVY = ["#090c20", "#121a3a", "#1e2c58", "#2e4378"];
const SHIRT = ["#5e626e", "#8e94a2", "#c0c4ce", "#e8eaf0"];
const WOOD = ["#26140a", "#44261a", "#683e22", "#8e5a32", "#b47e4c"];
const CREAM = ["#5e5040", "#9c8868", "#d2be94", "#f0e2bc"];
const BRICK = ["#1c1014", "#2e1a1e", "#432528", "#5a3234", "#724240"];
const STEAM = ["#8a8e9a", "#b4b8c4", "#dcdee6"];

export const CYBERPUNK_RAIL_WIDTH = 320;

/**
 * The cook behind the counter, facing out: `scoop` has the ladle in the pot at his left (our
 * right), otherwise he pours it into the bowl in his other hand. 32 x 36; the counter hides him
 * from the waist (the bottom of the picture).
 */
function cook(scoop: boolean): Pix {
  const k = new Pix(32, 36);
  // His shirt, and the apron over it.
  k.poly(
    [
      [3, 36],
      [4, 21],
      [8, 17],
      [17, 17],
      [21, 21],
      [22, 36],
    ],
    shade(SHIRT, 3, 17, 19, 19, 0.4),
  );
  k.poly(
    [
      [6, 36],
      [6, 22],
      [9, 20],
      [16, 20],
      [19, 22],
      [19, 36],
    ],
    shade(NAVY, 6, 20, 13, 16, 0.4),
  );
  k.rect(8, 17, 1, 4, NAVY[2]!).rect(16, 17, 1, 4, NAVY[2]!);
  // The bowl in his right hand (our left), held out over the counter.
  k.taper(
    [
      [5, 21],
      [3, 27],
      [7, 30],
    ],
    3,
    2.6,
    SHIRT[1]!,
  );
  k.ellipse(7.5, 30, 1.6, 1.4, SKIN[2]!);
  k.poly(
    [
      [3, 29],
      [13, 29],
      [11, 33],
      [5, 33],
    ],
    (x, y) => (y === 29 ? CREAM[3]! : x < 6 ? CREAM[2]! : CREAM[1]!),
  );
  k.rect(5, 30, 7, 1, RED[2]!);
  // His other arm, out to the pot with the ladle, or across to pour.
  const hand: [number, number] = scoop ? [28, 29] : [15, 25];
  k.taper([[19, 21], scoop ? [25, 25] : [20, 26], hand], 3, 2.6, SHIRT[1]!);
  k.ellipse(hand[0], hand[1], 1.6, 1.5, SKIN[3]!);
  if (scoop) k.line(hand[0], hand[1], 30, 35, 1, STEEL[6]!);
  else k.line(hand[0], hand[1], 10, 27, 1, STEEL[6]!).rect(9, 27, 3, 2, STEEL[5]!).set(9, 28, CREAM[3]!);
  // His head: a towel tied round it, black hair, a steady look.
  k.rect(10, 13, 5, 5, SKIN[1]!);
  k.ellipse(12.5, 8.5, 5.6, 6.4, shade(SKIN, 7, 2, 11, 13, 0.35));
  k.ellipse(12.5, 4.6, 6, 3.4, HAIR[2]!).rect(7, 4, 2, 6, HAIR[1]!).rect(17, 4, 2, 6, HAIR[1]!);
  k.rect(6, 4, 14, 2, (x) => SHIRT[x < 11 ? 3 : 2]!).set(18, 4, RED[3]!).set(19, 3, RED[3]!).set(19, 5, RED[2]!);
  k.set(10, 9, INK).set(15, 9, INK).rect(9, 8, 2, 1, HAIR[3]!).rect(14, 8, 2, 1, HAIR[3]!);
  k.set(12, 11, SKIN[1]!).rect(11, 13, 4, 1, SKIN[1]!);
  k.set(7, 9, SKIN[2]!).set(18, 9, SKIN[1]!);
  return k.outline(INK);
}

/**
 * The courier on a stool at the counter, seen from behind: a pink bob, headphones, a yellow
 * jacket with a stripe that catches the light. `up` brings her chopsticks to her mouth. 22 x 40.
 */
function courierEating(up: boolean): Pix {
  const g = new Pix(22, 40);
  // Her legs down to the stool's foot ring, in dark trousers and boots.
  g.rect(6, 30, 4, 7, NAVY[2]!).rect(12, 30, 4, 7, NAVY[1]!);
  g.rect(5, 37, 5, 3, HAIR[2]!).rect(12, 37, 5, 3, HAIR[1]!);
  // The jacket, puffed, and a stripe across the back.
  g.poly(
    [
      [3, 31],
      [3, 19],
      [7, 14],
      [15, 14],
      [19, 19],
      [19, 31],
    ],
    (x, y) => ((y - 14) % 5 === 4 ? JACKET[1]! : ramp(JACKET, 0.95 - (y - 14) / 30 - (x - 3) / 40, x, y)),
  );
  g.rect(4, 24, 15, 2, SHIRT[2]!);
  // Elbows out at her sides; the right one (our right) rises as she eats.
  g.taper(
    [
      [5, 17],
      [1, 23],
      [4, 26],
    ],
    3.4,
    3,
    JACKET[2]!,
  );
  g.taper(up ? [[17, 17], [21, 19], [17, 15]] : [[17, 17], [21, 23], [18, 26]], 3.4, 3, JACKET[3]!);
  // Neck, hair, headphones.
  g.rect(9, 11, 4, 4, SKIN[2]!);
  g.ellipse(11, 7, 6.2, 6.4, (x, y) => ramp(PHAIR, 0.95 - (y - 1) / 16 - (x - 5) / 30, x, y));
  g.rect(5, 9, 13, 3, (x, y) => ramp(PHAIR, 0.5 - (x - 5) / 30, x, y));
  g.rect(5, 1, 12, 1, STEEL[5]!).rect(3, 6, 3, 4, STEEL[3]!).rect(16, 6, 3, 4, STEEL[2]!);
  return g.outline(INK);
}

/** Her stripe and her headphones' lights, which glow after dark. */
function courierGlow(up: boolean): Pix {
  const g = new Pix(22, 40);
  g.rect(4, 24, 15, 2, (x) => (x % 3 ? CYAN[3]! : CYAN[4]!));
  g.set(4, 7, PINK[4]!).set(17, 7, PINK[4]!);
  if (up) g.set(20, 16, CYAN[2]!);
  return g;
}

/** The courier standing beside her bike, cup in hand, facing the street (side view, facing left). 16 x 44. */
function courierStanding(): Pix {
  const g = new Pix(16, 44);
  g.rect(5, 30, 3, 11, NAVY[2]!).rect(8, 30, 3, 11, NAVY[1]!);
  g.rect(3, 41, 5, 3, HAIR[2]!).rect(8, 41, 4, 3, HAIR[1]!);
  g.poly(
    [
      [3, 31],
      [3, 18],
      [6, 13],
      [11, 13],
      [13, 18],
      [12, 31],
    ],
    (x, y) => ((y - 13) % 5 === 4 ? JACKET[1]! : ramp(JACKET, 0.95 - (y - 13) / 30 - (x - 3) / 30, x, y)),
  );
  g.rect(3, 24, 10, 2, SHIRT[2]!);
  g.taper(
    [
      [6, 16],
      [3, 23],
      [1, 20],
    ],
    3,
    2.6,
    JACKET[2]!,
  );
  g.rect(0, 16, 3, 4, CREAM[3]!).set(0, 16, CREAM[2]!);
  g.rect(7, 10, 3, 4, SKIN[2]!);
  g.ellipse(8, 6, 5.2, 5.6, (x, y) => ramp(PHAIR, 0.95 - (y - 1) / 14 - (x - 3) / 24, x, y));
  g.rect(3, 6, 3, 4, SKIN[3]!).set(3, 7, INK).set(2, 9, SKIN[2]!);
  g.rect(4, 1, 9, 1, STEEL[5]!).rect(7, 5, 3, 4, STEEL[3]!);
  return g.outline(INK);
}

/** Her hover-bike, side on and facing left, `rider` on it or parked. 40 x 22 (the rider's head at the top). */
function hoverBike(rider: boolean): Pix {
  const b = new Pix(40, 22);
  const y0 = 10;
  // The hull: a long nose to the left, a fin at the back.
  b.poly(
    [
      [1, y0 + 6],
      [7, y0 + 3],
      [20, y0 + 2],
      [33, y0 + 1],
      [38, y0 + 3],
      [37, y0 + 8],
      [26, y0 + 9],
      [6, y0 + 9],
    ],
    (x, y) => (y === y0 + 6 ? HAIR[2]! : ramp(JACKET, 0.95 - (y - y0) / 10 - (x - 1) / 80, x, y)),
  );
  b.rect(22, y0, 11, 2, HAIR[2]!).rect(23, y0 - 1, 9, 1, HAIR[1]!);
  b.line(8, y0 + 3, 6, y0 - 1, 1.2, STEEL[5]!).rect(4, y0 - 2, 4, 1, HAIR[2]!);
  b.rect(34, y0 + 2, 3, 5, STEEL[3]!);
  if (rider) {
    // Her, leaning over the bars.
    b.rect(18, y0 + 2, 6, 5, NAVY[2]!).rect(14, y0 + 6, 4, 3, HAIR[2]!);
    b.poly(
      [
        [12, y0 - 2],
        [16, y0 - 6],
        [24, y0 - 6],
        [25, y0 + 2],
        [16, y0 + 2],
      ],
      (x, y) => ramp(JACKET, 0.9 - (y - y0 + 6) / 14, x, y),
    );
    b.taper(
      [
        [15, y0 - 4],
        [9, y0 - 2],
        [6, y0 - 2],
      ],
      2.6,
      2.2,
      JACKET[2]!,
    );
    b.ellipse(16, y0 - 9, 4.4, 4.2, (x, y) => ramp(PHAIR, 0.9 - (y - y0 + 13) / 10, x, y));
    b.rect(11, y0 - 10, 4, 3, SKIN[3]!).set(12, y0 - 9, INK);
    b.rect(13, y0 - 13, 7, 1, STEEL[5]!);
    // The box for the orders on her back.
    b.rect(22, y0 - 9, 9, 8, (x, y) => ramp(TEAL, 0.9 - (y - y0 + 9) / 12 - (x - 22) / 30, x, y)).rect(22, y0 - 9, 9, 1, TEAL[4]!);
  }
  return b.outline(INK);
}

/** The bike's light: the lamp at its nose, the thruster at its tail and the glow it hovers on. */
function hoverGlow(on: boolean): Pix {
  const g = new Pix(40, 22);
  g.rect(1, 15, 2, 2, on ? AMBER[5]! : AMBER[3]!);
  g.rect(37, 12, 2, 4, CYAN[4]!).set(39, 13, CYAN[2]!).set(39, 14, CYAN[2]!);
  for (let x = 5; x < 36; x++) {
    g.set(x, 20, x % 2 ? CYAN[2]! : CYAN[3]!);
    if (threshold(x, 21) < 0.5) g.set(x, 21, CYAN[1]!);
  }
  return g;
}

/** The robot cat: sitting (its tail up or down), or curled asleep. Facing left. 15 x 13. */
function robotCat(pose: "sit" | "tail" | "sleep"): Pix {
  const key = { A: STEEL[6]!, M: STEEL[5]!, m: STEEL[4]!, d: STEEL[3]!, e: INK, T: STEEL[5]!, j: STEEL[2]! };
  const rows =
    pose === "sleep"
      ? ["...............", "...............", "...............", "...............", "...............", "...............", "......A.A......", "....MMMMMMmm...", "..MMMMMMMMMMmd.", ".MMMMMMMMMMMmdT", ".MjMMMMMMMMmdTT", "..ddmmmmmmmdd..", "..............."]
      : pose === "tail"
        ? [".A....A........", ".AA..AA........", ".MMMMMM........", "MeMMMeM.....T..", ".MMMMMM.....T..", "..MMMMm.....T..", "..MMMMMMm..T...", ".MMMMMMMMm.T...", ".MMMMMMMMmTT...", ".MMMMMMMMmd....", ".Mj.Mj.MMmd....", ".Mj.Mj..Md.....", "..............."]
        : [".A....A........", ".AA..AA........", ".MMMMMM........", "MeMMMeM........", ".MMMMMM........", "..MMMMm........", "..MMMMMMm......", ".MMMMMMMMm.....", ".MMMMMMMMmTTT..", ".MMMMMMMMmd..T.", ".Mj.Mj.MMmd....", ".Mj.Mj..Md.....", "..............."];
  return grid(rows, key).outline(INK);
}

/** Its eyes (and a light on its collar): bright after dark, a faint blue by day. */
function catEyes(pose: "sit" | "tail" | "sleep", on: boolean): Pix {
  const g = new Pix(15, 13);
  if (pose === "sleep") return g.set(4, 9, on ? CYAN[3]! : CYAN[1]!);
  g.set(1, 3, on ? CYAN[5]! : CYAN[3]!).set(5, 3, on ? CYAN[5]! : CYAN[3]!).set(3, 6, on ? PINK[4]! : PINK[2]!);
  return g;
}

/** A delivery drone side on, a parcel in its claw or not; its rotors blur in two pictures. 26 x 15. */
function drone(blur: 0 | 1, parcel: boolean): Pix {
  const d = new Pix(26, 15);
  for (const x0 of [0, 18]) {
    if (blur) d.rect(x0 + 1, 0, 6, 1, STEEL[6]!).set(x0, 0, STEEL[4]!).set(x0 + 7, 0, STEEL[4]!);
    else d.rect(x0, 0, 3, 1, STEEL[7]!).rect(x0 + 5, 0, 3, 1, STEEL[5]!);
    d.rect(x0 + 3, 1, 2, 2, STEEL[3]!);
  }
  d.rect(4, 3, 18, 1, STEEL[4]!).rect(4, 4, 18, 1, STEEL[2]!);
  d.poly(
    [
      [8, 2],
      [18, 2],
      [17, 7],
      [9, 7],
    ],
    shade(STEEL, 8, 2, 10, 5, 0.5),
  );
  d.rect(9, 5, 8, 1, HAIR[2]!);
  d.line(10, 8, 9, 10, 1, STEEL[4]!).line(16, 8, 17, 10, 1, STEEL[4]!);
  if (parcel) d.rect(9, 10, 9, 5, (x, y) => (x === 13 ? CREAM[3]! : ramp(WOOD, 0.95 - (y - 10) / 8 - (x - 9) / 24, x, y)));
  return d.outline(INK);
}

/** Its lights: red to port, green to starboard, and the camera's eye. */
function droneLights(): Pix {
  return new Pix(26, 15).set(4, 2, RED[4]!).set(21, 2, "#5cff9a").set(13, 5, CYAN[5]!).set(12, 5, CYAN[3]!);
}

/** An advertising screen: a few pictures in turn, each a little scene in light. 44 x 26. */
function billboardPictures(): Pix[] {
  const W = 40;
  const H = 22;
  const screen = (bg: readonly string[], draw: (px: Pix) => void) => {
    const px = new Pix(W, H);
    px.rect(0, 0, W, H, (x, y) => ramp(bg, 0.25 + (1 - y / H) * 0.35 + ((x + y) % 7 === 0 ? 0.08 : 0), x, y));
    draw(px);
    // Scan lines.
    for (let y = 1; y < H; y += 3) for (let x = 0; x < W; x++) if (px.get(x, y)) px.set(x, y, mix3(px.get(x, y)!, "#000000", 0.18));
    return px;
  };
  const glyphs = (px: Pix, idx: number[], x0: number, y0: number, col: string) => {
    const l = lettering(idx);
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.get(x, y)) px.set(x0 + x, y0 + y, col);
  };
  return [
    // A bowl of noodles, steaming.
    screen(AMBER, (px) => {
      for (let y = 0; y < BOWL.h; y++)
        for (let x = 0; x < BOWL.w; x++) if (BOWL.get(x, y)) px.rect(11 + x * 2, 4 + y * 2, 2, 2, y < 3 ? STEEL[7]! : x % 3 ? "#fff2d0" : RED[3]!);
      glyphs(px, [7, 1], 26, 14, "#fff2d0");
    }),
    // A cat's face (the city's favourite robot pet).
    screen(VIOLET, (px) => {
      px.poly(
        [
          [9, 4],
          [13, 9],
          [27, 9],
          [31, 4],
          [31, 18],
          [9, 18],
        ],
        STEEL[7]!,
      );
      px.rect(14, 11, 3, 2, CYAN[4]!).rect(23, 11, 3, 2, CYAN[4]!).rect(19, 15, 2, 1, PINK[4]!);
      glyphs(px, [9], 33, 3, PINK[5]!);
    }),
    // Just the letters.
    screen(PINK, (px) => {
      glyphs(px, [0, 3, 8], 3, 4, "#ffd2ea");
      glyphs(px, [5, 2, 4, 6], 3, 13, CYAN[5]!);
    }),
  ];
}

/** Two colours mixed, as hex. */
const mix3 = (a: string, b: string, t: number) => toHex(mix(hex(a), hex(b), t));

// ---- the special days ----------------------------------------------------------------------

/** The day's colours, for strings of bulbs. */
function festiveColors(day: string | null): string[] | null {
  switch (day) {
    case null:
      return null;
    case "christmas":
      return [RED[3]!, "#46c46a", AMBER[4]!];
    case "halloween":
      return [AMBER[3]!, VIOLET[3]!];
    case "valentine":
      return [PINK[3]!, RED[3]!, PINK[4]!];
    case "easter":
      return ["#f4b8d0", "#a8d8f0", "#f8e08a", "#b8e8a0"];
    case "new-year":
      return [AMBER[4]!, "#e8eef8", AMBER[3]!];
    default:
      return [PINK[3]!, CYAN[3]!, AMBER[3]!, "#5cff9a"];
  }
}

/** A string of coloured bulbs from x0 to x1 at y (sagging a pixel between hooks), lit after dark. */
function bulbs(c: Ctx, x0: number, x1: number, y: number): string {
  const colors = festiveColors(c.p.look.celebration);
  if (!colors) return "";
  const wire = new Pix(x1 + 2, y + 4);
  const lamps = new Pix(x1 + 2, y + 4);
  for (let x = x0; x <= x1; x++) wire.set(x, y + ((x - x0) % 8 > 1 && (x - x0) % 8 < 6 ? 1 : 0), HAIR[1]!);
  for (let x = x0 + 3, i = 0; x <= x1 - 2; x += 4, i++) lamps.set(x, y + ((x - x0) % 8 > 1 && (x - x0) % 8 < 6 ? 2 : 1), colors[i % colors.length]!);
  const on = signsOn(c.part);
  return out(c, wire) + (on ? `<g${c.p.light}>${glow(c, lamps)}</g>` : out(c, lamps));
}

/** Something for the special days, standing at (x, y) (its foot). */
function festive(c: Ctx, px: Pix, x: number, y: number) {
  const day = c.p.look.celebration;
  if (!day) return;
  if (day === "christmas") {
    // A little tree with a star.
    for (let i = 0; i < 9; i++) px.rect(x - Math.floor(i / 2), y - 10 + i, Math.floor(i / 2) * 2 + 1, 1, i % 3 === 2 ? "#2f7d48" : "#3f9a5a");
    px.set(x, y - 11, AMBER[4]!).rect(x, y - 1, 1, 1, WOOD[2]!).set(x - 2, y - 5, RED[3]!).set(x + 2, y - 3, AMBER[3]!);
  } else if (day === "halloween") {
    px.ellipse(x, y - 3, 4, 3, (xx) => (xx < x - 1 ? "#e8822a" : "#c4561a")).rect(x, y - 7, 1, 2, "#3f7a2a");
    px.set(x - 2, y - 4, AMBER[5]!).set(x + 1, y - 4, AMBER[5]!).rect(x - 1, y - 2, 3, 1, AMBER[4]!);
  } else if (day === "valentine") {
    px.stamp(grid([".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."], { "#": PINK[3]! }), x - 3, y - 7);
  } else if (day === "easter") {
    for (const [dx, col] of [
      [-4, "#f4b8d0"],
      [0, "#a8d8f0"],
      [4, "#f8e08a"],
    ] as const)
      px.ellipse(x + dx, y - 2, 1.4, 2, col).set(x + dx, y - 3, "#ffffff");
  } else if (day === "birthday" || day === "party") {
    // Balloons on strings.
    for (const [dx, h, col] of [
      [-3, 14, PINK[3]!],
      [1, 17, CYAN[3]!],
      [4, 13, AMBER[3]!],
    ] as const)
      px.line(x, y, x + dx, y - h + 3, 0.6, STEEL[6]!).ellipse(x + dx, y - h, 2, 2.5, col).set(x + dx - 1, y - h - 1, "#ffffff");
  } else {
    // A little pennant in the day's colours.
    px.rect(x, y - 10, 1, 10, STEEL[5]!);
    px.poly(
      [
        [x + 1, y - 10],
        [x + 7, y - 8],
        [x + 1, y - 6],
      ],
      AMBER[3]!,
    );
  }
}

/** A paper lantern, 5 x 7: lit after dark. */
function lantern(px: Pix, x: number, y: number) {
  px.rect(x + 2, y, 1, 1, HAIR[2]!).rect(x, y + 1, 5, 1, HAIR[2]!);
  px.ellipse(x + 2.5, y + 4, 2.6, 2.4, (xx, yy) => ramp(RED, 0.8 - (yy - y - 2) / 6 - (xx - x) / 12, xx, yy));
  px.rect(x + 1, y + 6, 3, 1, HAIR[2]!);
}

export function cyberpunkRail(p: Paint, height: number): string {
  const c = ctx(p, 77);
  const { part } = c;
  const W = CYBERPUNK_RAIL_WIDTH / c.u;
  const RH = Math.ceil(height / c.u);
  const gy = RH - 10; // the sidewalk
  const on = signsOn(part);
  const night = dark(part);
  const late = part === "midnight";
  const open = !late;
  const fx = 128; // the building's face
  const s0 = 30; // the stall, from here
  const s1 = 124; // to here
  const roof = gy - 80;
  const awning = gy - 74;
  const counter = gy - 24;

  addLight(c, 80, roof - 8, 34, AMBER[3]!, 0.36);
  addLight(c, 120, gy - 170, 30, PINK[3]!, 0.34);
  if (open) addLight(c, 78, counter - 14, 44, WARM[3]!, 0.32);
  for (const x of [44, 78, 112]) if (open || x === 78) addLight(c, x + 2.5, awning + 16, 12, RED[3]!, 0.3);

  let s = "";
  const px = new Pix(W, RH);
  // The building: brick, floors of windows, a pipe down its corner, a door to the street.
  px.rect(fx, 0, W - fx, gy, (x, y) => {
    const course = y % 4 === 3;
    const joint = (x + (Math.floor(y / 4) % 2) * 3) % 6 === 5;
    return course || joint ? BRICK[0]! : ramp(BRICK, 0.62 - (x - fx) / 70 + ((hash(x >> 1, y >> 2) % 5) - 2) * 0.04, x, y);
  });
  px.rect(fx, 0, 1, gy, BRICK[4]!);
  const floors: number[] = [];
  for (let y = gy - 104; y > 8; y -= 34) floors.push(y);
  for (const y of floors)
    for (const x of [fx + 5, fx + 19]) {
      px.rect(x - 1, y - 1, 12, 15, CONCRETE[4]!).rect(x, y, 10, 13, (xx, yy) => ramp(GLASS, 0.55 - (yy - y) / 30 - (xx - x) / 40, xx, yy));
      px.rect(x - 1, y + 14, 12, 1, CONCRETE[6]!);
      if (hash(x, y) % 3 === 0) px.rect(x + 1, y + 15, 8, 5, (xx) => STEEL[xx < x + 3 ? 6 : 4]!).rect(x + 3, y + 16, 4, 3, STEEL[2]!);
    }
  px.rect(W - 4, 0, 2, gy, (x) => STEEL[x === W - 4 ? 5 : 3]!);
  px.rect(fx + 8, gy - 26, 14, 26, (x) => (x === fx + 8 ? STEEL[5]! : WOOD[2]!)).rect(fx + 7, gy - 27, 16, 1, CONCRETE[6]!);
  // Wires across from the building, sagging, with lanterns on the lower one.
  const wire = (y0: number, y1: number, sag: number) => {
    for (let x = 0; x < fx; x++) {
      const t = x / fx;
      px.set(x, Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)), HAIR[1]!);
    }
  };
  wire(roof - 64, roof - 70, 10);
  wire(roof - 40, roof - 52, 6);
  // The stall: a sign box on its roof, a striped awning, the back wall with shelves and a menu, a counter.
  px.rect(s0 + 6, roof, s1 - s0 - 12, 6, (x, y) => ramp(STEEL, 0.5 - (y - roof) / 12 - (x - s0) / 300, x, y));
  px.rect(s0 + 2, awning, s1 - s0 - 4, 12, (x, y) => {
    const stripe = Math.floor((x - s0) / 6) % 2;
    const pal = stripe ? CREAM : RED;
    return ramp(pal, 0.85 - (y - awning) / 16, x, y);
  });
  for (let x = s0 + 2; x < s1 - 2; x++) if ((x - s0) % 6 === 2 || (x - s0) % 6 === 3) px.set(x, awning + 12, Math.floor((x - s0) / 6) % 2 ? CREAM[1]! : RED[1]!);
  // Inside the stall (lit by its lamps after dark, see below): the back wall with shelves of
  // bowls and a menu, the stove and the pot, the counter and its front of slats.
  const stall = new Pix(W, RH);
  stall.rect(s0 + 4, awning + 12, s1 - s0 - 8, counter - awning - 12, (x, y) => ramp(WOOD, 0.4 - (y - awning) / 120, x, y));
  for (const y of [awning + 18, awning + 26]) {
    stall.rect(s0 + 6, y, 20, 1, WOOD[4]!);
    for (let x = s0 + 7; x < s0 + 25; x += 4) stall.rect(x, y - 3, 3, 3, (xx) => (xx === x ? CREAM[3]! : CREAM[2]!)).rect(x, y - 2, 3, 1, RED[2]!);
  }
  stall.rect(s1 - 26, awning + 15, 18, 12, STEEL[1]!).rect(s1 - 27, awning + 14, 20, 1, WOOD[4]!);
  stall.rect(86, counter - 4, 20, 4, STEEL[2]!);
  stall.rect(88, counter - 14, 16, 10, (x, y) => ramp(STEEL, 0.85 - (x - 88) / 20 - (y - counter + 14) / 30, x, y)).rect(87, counter - 14, 18, 1, STEEL[7]!);
  stall.rect(s0, counter, s1 - s0, 3, (_x, y) => (y === counter ? WOOD[4]! : WOOD[3]!));
  stall.rect(s0 + 2, counter + 3, s1 - s0 - 4, gy - counter - 3, (x, y) => (x % 5 === 0 ? WOOD[1]! : ramp(WOOD, 0.55 - (y - counter) / 40, x, y)));
  const stool = (x: number) => {
    px.rect(x - 4, gy - 13, 9, 2, (xx) => (xx < x ? RED[3]! : RED[2]!)).rect(x - 3, gy - 11, 7, 1, RED[1]!);
    px.rect(x, gy - 10, 1, 10, STEEL[6]!).rect(x - 3, gy - 5, 7, 1, STEEL[5]!).rect(x - 3, gy - 1, 7, 1, STEEL[4]!);
  };
  stool(50);
  stool(104);
  // The sidewalk, the kerb, a strip of road.
  px.rect(0, gy, W, 4, (x, y) => ((x + (y - gy > 1 ? 5 : 0)) % 11 === 0 ? CONCRETE[2]! : ramp(CONCRETE, 0.5 - (y - gy) * 0.06, x, y)));
  px.rect(0, gy + 4, W, 1, CONCRETE[6]!).rect(0, gy + 5, W, RH - gy - 5, (x, y) => (y === gy + 7 && x % 12 < 6 ? CONCRETE[5]! : ASPHALT[2]!));
  // In the small hours the stall is shut: a shutter down over the back wall.
  if (late) stall.rect(s0 + 4, awning + 12, s1 - s0 - 8, counter - awning - 12, (x, y) => (y % 3 === 0 ? STEEL[2]! : ramp(STEEL, 0.5 - (y - awning) / 80, x, y)));
  // In the morning it's half up.
  if (part === "morning") stall.rect(s0 + 4, awning + 12, s1 - s0 - 8, 9, (_x, y) => (y % 3 === 0 ? STEEL[2]! : STEEL[4]!));
  // She eats in the afternoon and at night (her order box on the sidewalk by her stool).
  const eating = part === "afternoon" || part === "night";
  if (p.look.snow) px.snow("#e8eef8", 2, 9);
  s += out(c, px);
  festive(c, stall, s0 + 10, counter);
  if (p.look.snow) stall.snow("#e8eef8", 2, 9);
  s += late ? out(c, stall) : lamplit(c, stall);
  s += bulbs(c, s0 + 2, s1 - 3, awning + 13);

  // Light: the menu, lit windows, the lanterns.
  const lit = new Pix(W, RH);
  if (open) {
    for (let y = awning + 17; y < awning + 25; y += 2) lit.rect(s1 - 24, y, 6 + (hash(y, 3) % 8), 1, on ? AMBER[4]! : CREAM[2]!);
    if (on) lit.rect(s0 + 4, awning + 12, s1 - s0 - 8, 1, WARM[4]!);
  }
  if (night || part === "golden")
    for (const y of floors)
      for (const x of [fx + 5, fx + 19]) if (hash(x, y + 1) % 5 < (late ? 1 : 3)) lit.rect(x, y, 10, 13, (_x, yy) => ((yy - y) % 3 === 2 ? WARM[1]! : WARM[late ? 2 : 3]!));
  s += glow(c, lit);
  const lamps = new Pix(W, RH);
  for (const x of [44, 78, 112]) lantern(lamps, x, awning + 13);
  s += out(c, lamps);
  if (on) {
    const glowLamps = new Pix(W, RH);
    for (const x of [44, 78, 112]) if (open || x === 78) glowLamps.ellipse(x + 2.5, awning + 17, 2, 1.8, x === 78 ? AMBER[4]! : RED[4]!);
    s += `<g${c.p.light}>${glow(c, glowLamps)}</g>`;
  }
  // The signs: a bowl of noodles over the stall, letters down the building.
  s += neon(c, BOWL, AMBER, 64, roof - 10);
  s += neon(c, lettering([6, 1]), PINK, 76, roof - 9);
  s += neon(c, lettering([2, 7, 3, 4, 9], true), PINK, fx - 10, gy - 200, { buzz: late });
  // The screen high on the building, on its brackets: its pictures take turns, day and night.
  const by = Math.max(6, gy - 300);
  const frame = new Pix(W, RH);
  frame.rect(fx - 46, by - 2, 44, 26, (x, y) => (y === by - 2 || x === fx - 46 ? STEEL[5]! : STEEL[2]!));
  frame.rect(fx - 2, by + 2, 2, 2, STEEL[4]!).rect(fx - 2, by + 18, 2, 2, STEEL[4]!);
  frame.line(fx - 30, by + 24, fx, by + 34, 1, STEEL[3]!);
  s += out(c, frame);
  const ads = billboardPictures();
  const dim = on ? "" : ' opacity="0.82"';
  s += `<g${dim}>${frames(c, ads, fx - 44, by, 12, 0, false)}</g>`;
  const bracket = new Pix(W, RH).rect(fx - 12, gy - 202, 12, 1, STEEL[4]!).rect(fx - 12, gy - 170, 12, 1, STEEL[4]!);
  s += out(c, bracket);

  // The cast.
  if (open) {
    const pics = [cook(true), cook(false)];
    s += `<g${c.p.actor("cook", [70 * c.u, (counter - 18) * c.u])}>${frames(c, pics, 56, counter - 36, 2.4, 0, "lamp")}</g>`;
    // Steam off the pot.
    if (c.animated)
      for (let i = 0; i < 3; i++) {
        const puff = new Pix(4, 3).rect(1, 0, 2, 1, STEAM[2]!).rect(0, 1, 4, 1, STEAM[1]!).rect(1, 2, 2, 1, STEAM[0]!);
        s += drift(c, out(c, puff, 92 + i * 4, counter - 17), (i - 1) * 4 * c.u, -22 * c.u, 3.2, i * 1.07, "smoke");
      }
  }
  if (eating) {
    s += `<g${c.p.actor("courier", [50 * c.u, (gy - 30) * c.u])}>${frames(c, [courierEating(false), courierEating(true)], 39, gy - 52, 1.8, 0.3, "lamp")}${on ? `<g${c.p.light}>${frames(c, [courierGlow(false), courierGlow(true)], 39, gy - 52, 1.8, 0.3, false)}</g>` : ""}</g>`;
  }
  if (!late) {
    // Her bike, hovering at the kerb (bobbing a pixel), and her beside it in the morning or on it at golden hour.
    const riding = part === "golden";
    const bx = 2;
    const by = gy - 24;
    const bike = [hoverBike(riding), hoverBike(riding)];
    const glowB = hoverGlow(on);
    const bob = (dy: number) => (px2: Pix) => new Pix(px2.w, px2.h + 1).stamp(px2, 0, dy);
    const body = frames(c, bike.map(bob(0)).map((b, i) => (i ? bob(1)(bike[1]!) : b)), bx, by, 1.4) + frames(c, [bob(0)(glowB), bob(1)(glowB)], bx, by, 1.4, 0, false);
    s += `<g${c.p.actor(riding ? "courier" : "bike", [(bx + 20) * c.u, (by + 12) * c.u])}>${body}</g>`;
    if (part === "morning") s += `<g${c.p.actor("courier", [52 * c.u, (gy - 22) * c.u])}>${out(c, courierStanding(), 44, gy - 44)}</g>`;
  }
  // The robot cat: on the awning by day, on an air conditioner after dark, asleep in the small hours.
  const catPose = late ? "sleep" : "sit";
  const [cx, cy] = night && !late ? [fx + 2, floors[0]! + 7] : [108, awning - 13];
  const cat = late ? [robotCat("sleep")] : [robotCat("sit"), robotCat("tail")];
  const eyes = late ? [catEyes("sleep", on)] : [catEyes(catPose, on), catEyes("tail", on)];
  s += `<g${c.p.actor("cat", [(cx + 7) * c.u, (cy + 7) * c.u])}>${frames(c, cat, cx, cy, 3.2)}${frames(c, eyes, cx, cy, 3.2, 0, false)}</g>`;
  // The drone: passing over with a parcel, or docked on the stall's roof in the small hours.
  // (It carries a parcel by day, flies light after dark.)
  const [dx, dy] = late ? [38, roof - 15] : [6, roof - 36];
  const parcel = !late && !night;
  const rotors = late ? [drone(0, false)] : [drone(0, parcel), drone(1, parcel)];
  let craft = frames(c, rotors, dx, dy, 0.2) + beacon(c, glow(c, droneLights(), dx, dy), 1.6, 0);
  if (!late && c.animated) craft = `<g${c.p.move("px-nudge", undefined, 0, 1.6, `--nx:0px;--ny:${c.u}px`)}>${craft}</g>`;
  s += `<g${c.p.actor("drone", [(dx + 13) * c.u, (dy + 7) * c.u])}>${craft}</g>`;
  // Rain: drips off the awning, puddles holding the signs.
  if (p.look.rain) {
    const wet = new Pix(W, RH);
    for (const [x, w] of [
      [8, 12],
      [62, 9],
      [96, 14],
      [140, 10],
    ] as const)
      for (let i = 0; i < w; i++) {
        const tint = on ? [PINK, AMBER, CYAN, RED][(x + i) % 4]![(i % 3) + 1]! : GLASS[6]!;
        wet.set(x + i, gy + 1, i === 0 || i === w - 1 ? CONCRETE[1]! : tint).set(x + i + 1, gy + 2, i < w - 2 ? (on ? tint : GLASS[5]!) : null);
      }
    s += on ? glow(c, wet, 0, 0, 'opacity="0.8"') : out(c, wet);
    if (c.animated)
      for (let i = 0; i < 6; i++) {
        const drop = new Pix(1, 2).set(0, 0, COOL[3]!).set(0, 1, COOL[2]!);
        s += drift(c, glow(c, drop, s0 + 6 + i * 15, awning + 13), 0, 20 * c.u, 0.9, i * 0.37, "drip");
      }
  }
  // Her order box, on the sidewalk by her stool while she eats: drawn last, in front of the counter,
  // and its own piece, so it can be snatched. The thief slips out of the building's door (marked,
  // unseen, so the desktop knows where it is).
  if (eating) s += `<g${c.p.actor("bag", [65 * c.u, gy * c.u])}>${lamplit(c, orderBox(new Pix(W, RH), 60, gy - 9))}</g>`;
  s += `<rect data-mark="door" x="${(fx + 8) * c.u}" y="${(gy - 26) * c.u}" width="${14 * c.u}" height="${26 * c.u}" fill="none"/>`;
  return s;
}

// ---- the courier's ride over the page (the desktop flies it when she's tapped) ----------------

/** Where the rider sits in `cyberpunkFlyer`'s drawing (units), and its size. */
export const CYBERPUNK_FLYER = { width: 104, height: 52, x: 62, y: 24 } as const;

/** The courier on her hover-bike, facing right, the thruster flickering; its boost (`.kd-fire`) waits for the desktop to show it. */
export function cyberpunkFlyer(p: Paint): string {
  const c = ctx(p, 83);
  const W = 52;
  const H = 26;
  const ox = 10;
  const oy = 2;
  const mirror = (px: Pix) => new Pix(px.w, px.h).stamp(px, 0, 0, true);
  let s = out(c, mirror(hoverBike(true)), ox, oy);
  const lights = mirror(hoverGlow(signsOn(c.part)));
  const dim = new Pix(lights.w, lights.h).stamp(lights, 0, 0);
  dim.map((col) => (col === CYAN[4]! ? CYAN[2]! : col));
  s += frames(c, [lights, dim], ox, oy, 0.16, 0, false);
  // The boost: a long flame of light out of the thruster, and streaks behind.
  const boost = new Pix(W, H);
  for (let x = 0; x < 10; x++) {
    boost.set(x, oy + 13, x < 4 ? CYAN[2]! : CYAN[4]!).set(x, oy + 14, x < 3 ? CYAN[1]! : x < 7 ? CYAN[3]! : CYAN[5]!);
    if (x > 4) boost.set(x, oy + 12, CYAN[3]!).set(x, oy + 15, CYAN[3]!);
  }
  for (const [x, y, w] of [
    [0, 8, 7],
    [3, 19, 6],
    [1, 4, 4],
  ] as const)
    boost.rect(x, y, w, 1, COOL[3]!);
  s += `<g class="kd-fire" opacity="0">${glow(c, boost)}</g>`;
  return s;
}


// ---- the bag snatch (the desktop plays it when the courier at the counter is tapped) -----------

const HOOD = ["#0c0b12", "#17151f", "#24212e", "#34303f", "#4a4560"];
const JEANS = ["#121828", "#1c2640", "#283656", "#3a4c72"];

type Joint = [number, number];
/** A pose, facing left: how high the body rides and how far it leans, then each knee and foot, each elbow and hand. */
interface Pose {
  bob: number;
  lean: number;
  near: readonly [Joint, Joint];
  far: readonly [Joint, Joint];
  nearArm: readonly [Joint, Joint];
  farArm: readonly [Joint, Joint];
}

/** A run in four beats: a foot strikes, the legs pass, the other foot strikes, they pass again. */
const RUN: Pose[] = [
  { bob: 0, lean: -1, near: [[8, 35], [5, 42]], far: [[15, 35], [19, 39]], nearArm: [[15, 21], [17, 17]], farArm: [[8, 20], [5, 17]] },
  { bob: -1, lean: -1, near: [[11, 36], [11, 43]], far: [[14, 33], [18, 36]], nearArm: [[14, 22], [13, 25]], farArm: [[9, 22], [8, 25]] },
  { bob: 0, lean: -1, near: [[15, 35], [19, 39]], far: [[8, 35], [5, 42]], nearArm: [[8, 20], [5, 17]], farArm: [[15, 21], [17, 17]] },
  { bob: -1, lean: -1, near: [[14, 33], [18, 36]], far: [[11, 36], [11, 43]], nearArm: [[9, 22], [8, 25]], farArm: [[14, 22], [13, 25]] },
];
/** A walk: the same four beats in shorter steps, upright. */
const WALK: Pose[] = [
  { bob: 0, lean: 0, near: [[10, 36], [8, 43]], far: [[13, 36], [15, 43]], nearArm: [[14, 22], [15, 27]], farArm: [[10, 22], [8, 27]] },
  { bob: -1, lean: 0, near: [[11, 36], [11, 43]], far: [[13, 35], [14, 40]], nearArm: [[12, 23], [12, 28]], farArm: [[11, 23], [11, 28]] },
  { bob: 0, lean: 0, near: [[13, 36], [15, 43]], far: [[10, 36], [8, 43]], nearArm: [[10, 22], [8, 27]], farArm: [[14, 22], [15, 27]] },
  { bob: -1, lean: 0, near: [[13, 35], [14, 40]], far: [[11, 36], [11, 43]], nearArm: [[11, 23], [11, 28]], farArm: [[12, 23], [12, 28]] },
];
/** Standing, feet apart, both hands up over the head. */
const CHEER: Pose = { bob: 0, lean: 0, near: [[13, 36], [15, 43]], far: [[10, 36], [8, 43]], nearArm: [[15, 9], [15, 1]], farArm: [[7, 9], [8, 1]] };

/** Her order box, 10 x 9 (it sits by her stool while she eats). */
const orderBox = (px: Pix, x: number, y: number) => px.rect(x, y, 10, 9, (xx, yy) => ramp(TEAL, 0.9 - (yy - y) / 12 - (xx - x) / 30, xx, yy)).rect(x, y, 10, 1, TEAL[4]!).rect(x + 4, y + 3, 2, 3, TEAL[1]!);

/**
 * Somebody on the move, side on and facing left, 24 wide and `h` tall (feet on the bottom row):
 * the courier (pink bob, headphones, yellow jacket with its stripe) or the thief (a hood, a red
 * mask, white trainers). `carry`: her box under his arm, in her arms in front, or over her head.
 */
function runner(who: "courier" | "thief", pose: Pose, carry: "none" | "under" | "front" | "over" = "none", h = 46): Pix {
  const g = new Pix(24, h);
  const oy = h - 46;
  const { bob, lean } = pose;
  const at = (j: Joint, upper: boolean): Joint => [j[0] + (upper ? lean : 0), j[1] + oy + (upper ? bob : 0)];
  const hip: Joint = [12, 29 + bob + oy];
  const sh: Joint = [11 + lean, 16 + bob + oy];
  const courier = who === "courier";
  const top = courier ? JACKET : HOOD;
  const legs = courier ? NAVY : JEANS;
  const arms: Pose = carry === "under" ? { ...pose, nearArm: [[14, 22], [10, 26]] } : carry === "front" ? { ...pose, nearArm: [[8, 23], [5, 26]], farArm: [[8, 21], [3, 22]] } : pose;
  const arm = (a: readonly [Joint, Joint], near: boolean) => {
    const e = at(a[0], true);
    const hand = at(a[1], true);
    g.taper([sh, e, hand], 3, 2.6, top[near ? 3 : 1]!);
    g.ellipse(hand[0], hand[1], 1.3, 1.3, SKIN[near ? 3 : 1]!);
  };
  const leg = (l: readonly [Joint, Joint], near: boolean) => {
    const knee = at(l[0], false);
    const foot = at(l[1], false);
    g.taper([hip, knee, foot], 4, 3, legs[near ? 2 : 0]!);
    if (courier) g.rect(foot[0] - 3, foot[1], 5, 2, HAIR[near ? 2 : 1]!);
    else g.rect(foot[0] - 3, foot[1], 5, 1, SHIRT[near ? 2 : 1]!).rect(foot[0] - 3, foot[1] + 1, 5, 1, near ? "#ffffff" : SHIRT[2]!);
  };
  // The far side first, a shade darker; the body; the near side.
  arm(arms.farArm, false);
  leg(pose.far, false);
  g.poly(
    [
      [sh[0] - 3, sh[1] - 2],
      [sh[0] + 4, sh[1] - 2],
      [hip[0] + 3, hip[1] + 1],
      [hip[0] - 3, hip[1] + 1],
    ],
    (x, y) => ramp(top, 0.9 - (y - sh[1]) / 30 - (x - sh[0] + 3) / 26, x, y),
  );
  if (courier) for (let x = Math.min(sh[0], hip[0]) - 3; x <= Math.max(sh[0], hip[0]) + 3; x++) for (const y of [hip[1] - 6, hip[1] - 5]) if (g.get(x, y) && x >= sh[0] - 4) g.set(x, y, SHIRT[2]!);
  leg(pose.near, true);
  if (carry === "under") orderBox(g, hip[0] - 3, hip[1] - 10);
  if (carry === "front") orderBox(g, sh[0] - 10, sh[1] + 4);
  if (carry === "over") orderBox(g, 7, oy - 9 + bob);
  arm(arms.nearArm, true);
  // The head.
  const hc: Joint = [sh[0] - 2, sh[1] - 9];
  g.rect(sh[0] - 1, sh[1] - 4, 3, 3, courier ? SKIN[2]! : HOOD[1]!);
  if (courier) {
    g.ellipse(hc[0], hc[1], 5.2, 5.6, (x, y) => ramp(PHAIR, 0.95 - (y - hc[1] + 5) / 14 - (x - hc[0] + 5) / 24, x, y));
    g.rect(hc[0] - 5, hc[1], 3, 4, SKIN[3]!).set(hc[0] - 5, hc[1] + 1, INK).set(hc[0] - 6, hc[1] + 3, SKIN[2]!);
    g.rect(hc[0] - 4, hc[1] - 5, 9, 1, STEEL[5]!).rect(hc[0] - 1, hc[1] - 1, 3, 4, STEEL[3]!);
  } else {
    g.ellipse(hc[0], hc[1], 5.2, 5.8, (x, y) => ramp(HOOD, 0.9 - (y - hc[1] + 5) / 14 - (x - hc[0] + 5) / 22, x, y));
    g.rect(hc[0] - 5, hc[1] - 1, 3, 4, SKIN[2]!).set(hc[0] - 5, hc[1], INK);
    g.rect(hc[0] - 6, hc[1] + 2, 5, 3, RED[2]!).set(hc[0] - 6, hc[1] + 2, RED[3]!).set(hc[0] + 4, hc[1] + 2, RED[1]!);
    g.rect(hc[0] - 2, hc[1] - 4, 1, 8, HOOD[4]!);
  }
  return g.outline(INK);
}

/** A cartoon brawl: a cloud of dust with a fist, a boot, a trainer and stars flying out of it. 56 x 44. */
function brawl(frame: number): Pix {
  const g = new Pix(56, 44);
  const fist = (x0: number, y0: number, x1: number, y1: number, sleeve: string, skin: string) => g.taper([[x0, y0], [x1, y1]], 3.2, 3, sleeve).ellipse(x1, y1, 1.8, 1.8, skin);
  const kick = (x0: number, y0: number, x1: number, y1: number, leg: string, shoe: string) => g.taper([[x0, y0], [x1, y1]], 3.4, 3, leg).rect(x1 - 2, y1 - 1, 5, 3, shoe);
  if (frame === 0) {
    fist(18, 20, 5, 16, JACKET[2]!, SKIN[3]!);
    kick(38, 30, 50, 34, JEANS[2]!, "#ffffff");
  } else if (frame === 1) {
    kick(20, 32, 8, 38, NAVY[2]!, HAIR[2]!);
    fist(36, 14, 46, 6, HOOD[3]!, SKIN[2]!);
  } else {
    fist(36, 18, 50, 13, JACKET[3]!, SKIN[3]!);
    kick(18, 28, 5, 30, JEANS[2]!, "#ffffff");
  }
  // The cloud, its puffs swelling and shifting from one picture to the next.
  const puffs = [
    [16, 24, 10],
    [28, 15, 11],
    [40, 23, 10],
    [21, 31, 9],
    [35, 31, 9],
    [28, 24, 12],
  ] as const;
  puffs.forEach(([x, y, rad], i) => {
    const j = ((i + frame) % 3) - 1;
    const swell = (i + frame) % 2;
    g.ellipse(x + j, y + (frame === 1 ? -j : j), rad + swell, rad - 1 + swell, (xx, yy) => ramp(STEAM, 1 - (yy - y + rad) / (rad * 2.8) + (hash(xx, yy) % 9 === 0 ? 0.12 : 0), xx, yy));
  });
  if (frame === 1) g.ellipse(27, 4, 3, 2.4, PHAIR[3]!);
  const star = (x: number, y: number) => g.rect(x - 2, y, 5, 1, AMBER[4]!).rect(x, y - 2, 1, 5, AMBER[4]!).set(x, y, "#ffffff");
  for (const [x, y] of frame === 0
    ? [[46, 5] as const]
    : frame === 1
      ? ([
          [6, 8],
          [50, 12],
        ] as const)
      : ([
          [10, 3],
          [47, 36],
        ] as const))
    star(x, y);
  return g.outline(INK);
}

/** The thief flat on his back, a knee up, stars going round his head. 40 x 22. */
function knockedOut(frame: number): Pix {
  const g = new Pix(40, 22);
  const hip: Joint = [23, 17];
  g.taper([hip, [35, 18]], 4, 3, JEANS[1]!).rect(35, 13, 2, 5, SHIRT[2]!).rect(37, 14, 1, 4, "#ffffff");
  g.taper([hip, [29, 11], [33, 18]], 4, 3, JEANS[2]!).rect(32, 18, 5, 2, "#ffffff");
  g.poly(
    [
      [8, 13],
      [24, 14],
      [24, 20],
      [8, 20],
    ],
    (x, y) => ramp(HOOD, 0.85 - (y - 13) / 14 - (x - 8) / 60, x, y),
  );
  g.taper([[11, 14], [7, 9], [4, 10]], 3, 2.6, HOOD[2]!).ellipse(4, 10, 1.3, 1.3, SKIN[2]!);
  g.taper([[16, 19], [21, 21]], 3, 2.6, HOOD[3]!).ellipse(21, 21, 1.2, 1, SKIN[3]!);
  g.ellipse(5, 16, 4.8, 4.6, (x, y) => ramp(HOOD, 0.85 - (y - 11) / 12, x, y));
  g.rect(3, 12, 4, 3, SKIN[2]!).set(3, 13, INK).set(5, 13, INK).rect(2, 14, 5, 2, RED[2]!);
  g.outline(INK);
  // Stars round his head (their round is a third of a turn, so it loops without a jump).
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + (frame * Math.PI) / 6;
    const x = Math.round(8 + Math.cos(a) * 6.5);
    const y = Math.round(6 + Math.sin(a) * 2.4);
    const near = Math.sin(a) >= 0;
    g.rect(x - 1, y, 3, 1, AMBER[near ? 4 : 2]!).rect(x, y - 1, 1, 3, AMBER[near ? 4 : 2]!).set(x, y, near ? "#ffffff" : AMBER[4]!);
  }
  return g;
}

/** The snatch's pictures, and their sizes in art pixels (the desktop places them by their bottom middle). */
export const CYBERPUNK_CHASE = {
  sneak: [24, 46],
  flee: [24, 46],
  run: [24, 46],
  chase: [24, 46],
  brawl: [56, 44],
  down: [40, 22],
  cheer: [24, 56],
  carry: [24, 46],
} as const;
export type ChasePiece = keyof typeof CYBERPUNK_CHASE;

/**
 * One picture of the bag snatch, facing left (the desktop turns them round): the thief creeping
 * up, running off with her box, running off without it; the courier giving chase; the brawl in a
 * cloud of dust; him seeing stars; her with the box held high, and carrying it back. Lit like the
 * cast under the stall's lamps, so they keep their colours out on the street.
 */
export function cyberpunkChase(p: Paint, piece: ChasePiece): string {
  const c = ctx(p, 61);
  const play = (pics: Pix[], period: number) => frames(c, pics, 0, 0, period, 0, "lamp");
  switch (piece) {
    case "sneak":
      return play(
        WALK.map((pose) => runner("thief", { ...pose, bob: pose.bob + 1, lean: -1 })),
        0.44,
      );
    case "flee":
      return play(
        RUN.map((pose) => runner("thief", pose, "under")),
        0.32,
      );
    case "run":
      return play(
        RUN.map((pose) => runner("thief", pose)),
        0.32,
      );
    case "chase":
      return play(
        RUN.map((pose) => runner("courier", pose)),
        0.24,
      );
    case "brawl":
      return play([0, 1, 2].map(brawl), 0.3);
    case "down":
      return play([0, 1, 2, 3].map(knockedOut), 0.8);
    case "cheer":
      return play(
        [CHEER, { ...CHEER, bob: -1 }].map((pose) => runner("courier", pose, "over", 56)),
        0.5,
      );
    case "carry":
      return play(
        WALK.map((pose) => runner("courier", pose, "front")),
        0.36,
      );
  }
}

// The Cyberpunk theme: a city of glass and neon, told in pixel art over the course of the day.
//
// The sidebar is the tower: a slim spire with a ring of light round its crown stands beside the
// clock; below it the tower widens into a shaft of plain dark glass behind the page list (life
// only at its edges: lit windows, corner lights, beacons), and its lobby opens onto the street at
// the foot. Behind the glass the city stands in three planes of haze, traffic streaming in the
// sky lanes. Up the right of the page a noodle stall keeps a small cast: the cook, a courier on
// a hover-bike, a robot cat and a delivery drone.
//
// Morning: shutters going up, the first drones, the cat stretching. Afternoon: the lunch rush,
// the courier eating at the counter. Golden hour: the glass turns orange and the signs flicker
// on. Night: every sign lit, the ring blazing, the stall full of lanterns. The small hours: most
// windows dark, a sign stuttering, the stall shut with one lantern left, the cat asleep.
//
// Built on the Medieval theme's pixel engine (pixel.ts); read shared/docs/medieval-theme.md for
// how pixel art is made, lit and moved, and docs/themes.md for the slots. Signs, screens and lit
// windows keep their own colours (`glow`); everything else is lit for the hour (`out`), and from
// golden hour on the signs throw their colour onto the glass and the street around them (`spill`).

import { hex, mix, toHex, type Rgb } from "../ambient/color";
import { dayPart, pattern, rng, SCENE_PANEL_WIDTH, type DayPart, type Paint } from "./kit";
import { grid, hash, Pix, ramp, shade, threshold, turnAt } from "./pixel";

/** Drawing units per pixel. */
const U = 2;

// ---- palette: ramps run dark to light ------------------------------------------------------

const INK = "#07070d";
const GLASS = ["#05070f", "#0a0f1d", "#10182c", "#17223c", "#1f2e4e", "#2a3d62", "#385078", "#4c6890"];
const STEEL = ["#0b0d13", "#151821", "#20242f", "#2d3240", "#3d4454", "#525b6e", "#6e788c", "#949eb2", "#c4ccda"];
const CONCRETE = ["#100f14", "#19171e", "#24212a", "#302c37", "#3e3a46", "#4f4a58", "#645e6e", "#7c7686"];
const ASPHALT = ["#09090e", "#101017", "#17171f", "#202029", "#2a2a35"];
const LEAF = ["#0c1e14", "#143224", "#1e4a32", "#2c6644", "#3e845a"];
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
 * Pictures of one thing that take turns, in the order listed: `period` seconds for the round.
 * Two, three or four pictures; when the art is still, only the first shows.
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

// ---- the tower (the sidebar) -----------------------------------------------------------------

/** The ring round the crown: its far arc (behind the spire) or its near arc, lit or as chrome. */
function ring(c: Ctx, cx: number, cy: number, side: "back" | "front", R: readonly [number, number] = [27, 7.5], r: readonly [number, number] = [21, 4.2]): string {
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
  if (!on) return `<g${c.p.poke("light")}>${chrome}</g>`;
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
  // The ring is the city's light switch: a tap puts the signs out, and on again.
  return `<g${c.p.poke("light")}>${chrome}<g${c.p.light}>${s}</g></g>`;
}

export function cyberpunkPanel(p: Paint, height: number): string {
  const c = ctx(p, 211);
  const { part } = c;
  const W = SCENE_PANEL_WIDTH / c.u;
  const H = Math.ceil(height / c.u);
  const gy = H - 6; // the sidewalk
  const podium = gy - 40; // the lobby's top
  const sx = 110; // the crown's middle (beside the clock)
  const ringY = 41;
  const shoulder = 74; // where the neck meets the setback
  const setX = 84;
  const body = 86; // where the shaft fills the sidebar: below the clock and the date
  const front = podium + 10;
  const on = signsOn(part);
  const night = dark(part);
  const late = part === "midnight";

  // The signs' light first, so the glass and the street take it.
  addLight(c, sx, ringY + 3, 34, CYAN[3]!, part === "golden" ? 0.22 : 0.36);
  addLight(c, 68, podium + 4, 34, PINK[3]!, 0.32);
  addLight(c, 68, gy - 8, 40, WARM[3]!, late ? 0.16 : 0.28);
  addLight(c, 104, gy - 12, 20, COOL[4]!, 0.4);

  let s = ring(c, sx, ringY, "back");
  const t = new Pix(W, H);
  // The antenna with its crossbars, and the dome.
  t.rect(sx - 1, 2, 2, 15, (x) => STEEL[x < sx ? 6 : 3]!);
  t.rect(sx - 4, 7, 8, 1, STEEL[4]!).rect(sx - 3, 11, 6, 1, STEEL[4]!);
  t.shape(sx - 12, 17, sx + 12, 27, (x, y) => ((x + 0.5 - sx) / 12) ** 2 + ((y + 0.5 - 27) / 10) ** 2 <= 1, shade(STEEL, sx - 12, 17, 24, 10, 0.6, 0.1));
  // The drum the ring turns round: glass in bands of floors, steel at its top and bottom.
  for (let y = 27; y < 46; y++)
    for (let x = sx - 13; x <= sx + 13; x++) {
      const edge = x === sx - 13 || x === sx + 13;
      const trim = y === 27 || y === 45 || (y - 27) % 6 === 5;
      t.set(x, y, trim ? STEEL[x < sx ? 6 : 4]! : edge ? STEEL[x < sx ? 5 : 2]! : ramp(GLASS, 0.7 - (x - sx + 13) / 34 - (y - 27) / 90, x, y));
    }
  // Under the drum the tower draws in to its neck, then steps out at the shoulders.
  t.poly(
    [
      [sx - 13, 46],
      [sx + 14, 46],
      [sx + 10, 51],
      [sx - 9, 51],
    ],
    shade(STEEL, sx - 13, 46, 27, 5, 0.5),
  );
  for (let y = 51; y < shoulder; y++)
    for (let x = sx - 9; x <= sx + 9; x++) {
      const fin = x === sx - 9 || x === sx - 3 || x === sx + 3 || x === sx + 9;
      if (fin) t.set(x, y, STEEL[x === sx - 9 ? 6 : x === sx + 9 ? 2 : 4]!);
      else t.set(x, y, ramp(GLASS, 0.6 - (x - sx + 9) / 40 - (y - 51) / 120, x, y));
    }
  t.rect(setX, shoulder, W - setX, body - shoulder, (x, y) => ramp(GLASS, 0.5 - (y - shoulder) / 60 - (x - setX) / 300, x, y));
  t.rect(setX, shoulder, W - setX, 1, STEEL[5]!).rect(setX, shoulder + 1, W - setX, 1, STEEL[2]!);
  // The shaft: plain dark glass behind the list, with a broad soft reflection running down across
  // it, a steel column at each edge and a narrow column of windows beside it.
  for (let y = body; y < podium; y++)
    for (let x = 0; x < W; x++) {
      const d = (x - 34) * 0.9 + (y - body) * 0.32 - 36;
      const refl = Math.max(0, 1 - Math.abs(d) / 38);
      t.set(x, y, ramp(GLASS, 0.36 + refl * 0.14 - (y - body) / (H * 3.2), x, y));
    }
  t.rect(0, body, setX, 1, STEEL[3]!);
  t.rect(0, body, 2, podium - body, (x) => STEEL[x === 0 ? 6 : 4]!);
  t.rect(W - 2, shoulder, 2, podium - shoulder, (x) => STEEL[x === W - 1 ? 2 : 3]!);
  for (let y = body + 2; y < podium - 2; y += 4)
    for (const x of [3, W - 7]) {
      t.rect(x, y, 4, 3, (xx, yy) => ramp(GLASS, 0.6 - (yy - y) * 0.06, xx, yy));
      t.rect(x - 1, y - 1, 6, 1, STEEL[2]!);
    }
  // The podium: a cornice, a band for the sign, the lobby's glass front, pillars at the ends.
  t.rect(0, podium, W, 1, CONCRETE[6]!).rect(0, podium + 1, W, 2, CONCRETE[4]!);
  t.rect(0, podium + 3, W, 7, CONCRETE[2]!);
  t.rect(0, front, W, gy - front, (x, y) => ramp(GLASS, 0.3 + (gy - y) / 120, x, y));
  for (let x = 10; x < W - 6; x += 14) t.rect(x, front, 1, gy - front, STEEL[4]!);
  t.rect(0, front, 7, gy - front, (x) => CONCRETE[x < 2 ? 5 : 3]!).rect(W - 7, front, 7, gy - front, (x) => CONCRETE[x > W - 3 ? 2 : 3]!);
  // The doors, under a canopy.
  t.rect(56, front + 6, 24, gy - front - 6, (x, y) => ramp(GLASS, 0.44 + (gy - y) / 100, x, y));
  t.rect(56, front + 6, 1, gy - front - 6, STEEL[6]!).rect(67, front + 6, 2, gy - front - 6, STEEL[5]!).rect(79, front + 6, 1, gy - front - 6, STEEL[3]!);
  t.rect(52, front + 3, 32, 2, (x) => STEEL[x < 60 ? 6 : 4]!).rect(52, front + 5, 32, 1, STEEL[1]!);
  // The sidewalk in slabs, the kerb, a strip of road.
  t.rect(0, gy, W, 4, (x, y) => ((x + (y - gy > 1 ? 4 : 0)) % 9 === 0 ? CONCRETE[2]! : ramp(CONCRETE, 0.5 - (y - gy) * 0.06, x, y)));
  t.rect(0, gy + 4, W, 1, CONCRETE[6]!).rect(0, gy + 5, W, H - gy - 5, ASPHALT[2]!);
  // A vending machine by the door, a planter, two bollards.
  t.rect(98, gy - 22, 13, 22, (x) => (x < 100 ? RED[3]! : x > 108 ? RED[1]! : RED[2]!));
  t.rect(100, gy - 20, 7, 12, on ? STEEL[1]! : STEEL[6]!);
  t.rect(100, gy - 6, 4, 2, INK).rect(108, gy - 18, 1, 3, STEEL[5]!);
  t.rect(42, gy - 7, 10, 7, (x) => CONCRETE[x < 44 ? 5 : 3]!);
  t.ellipse(47, gy - 10, 6, 4, shade(LEAF, 41, gy - 14, 12, 8, 0.5));
  for (const x of [20, 90]) t.rect(x, gy - 5, 2, 5, (xx) => STEEL[xx === x ? 6 : 3]!);
  if (p.look.snow) t.snow("#e8eef8", 2, 5);
  s += out(c, t);

  // Light from inside: the lobby from dusk to dawn, the crown's floors and a few windows at the
  // edges after dark (dim and scattered: bright marks beside the list read as a scrollbar).
  const glowing = new Pix(W, H);
  if (on || part === "morning") {
    const bright = night && !late ? 0.62 : late ? 0.4 : 0.48;
    for (let y = front + 1; y < gy; y++)
      for (let x = 7; x < W - 7; x++) {
        if (x % 14 === 10 || (x >= 56 && x < 80 && y >= front + 3 && y < front + 6)) continue;
        // Brightest under the ceiling lights, falling off toward the floor.
        const k = (y - front) / (gy - front);
        glowing.set(x, y, ramp(WARM, bright - k * 0.28 + (x % 7 === 3 && y < front + 3 ? 0.3 : 0), x, y));
      }
    // A desk, a plant and (until the small hours) people, as shadows against the light.
    glowing.rect(18, gy - 6, 20, 6, WARM[0]!).rect(18, gy - 7, 20, 1, WARM[1]!);
    glowing.rect(114, gy - 9, 2, 9, WARM[0]!).ellipse(115, gy - 11, 4, 3, WARM[0]!);
    const people = late ? [26] : [26, 44, 86];
    for (const x of people) glowing.rect(x, gy - 10, 3, 10, WARM[0]!).rect(x, gy - 12, 3, 2, WARM[0]!).set(x + 1, gy - 13, WARM[0]!);
  }
  if (on) {
    for (let y = body + 2; y < podium - 2; y += 4)
      for (const x of [3, W - 7]) {
        const h = hash(x, y) % 100;
        if (h < (late ? 10 : night ? 26 : 8)) glowing.rect(x, y, 4, 3, h % 4 ? WARM[h % 2 ? 2 : 1]! : COOL[2]!);
      }
    // The crown's floors, and its neck.
    for (const y of [29, 35, 41])
      for (let x = sx - 12; x <= sx + 12; x++) if (hash(x >> 2, y) % 4) glowing.rect(x, y, 1, 3, (hash(x >> 2, y) % 5 ? COOL : WARM)[night ? 3 : 2]!);
    for (let y = 53; y < shoulder - 1; y += 4) if (hash(sx, y) % 3) glowing.rect(sx - 8, y, 5, 2, COOL[2]!).rect(sx + 4, y, 5, 2, COOL[2]!);
  }
  if (night) for (let y = body; y < podium; y++) glowing.set(2, y, y % 3 ? CYAN[0]! : CYAN[1]!).set(W - 3, y, y % 3 ? VIOLET[0]! : VIOLET[1]!);
  if (on) glowing.rect(100, gy - 20, 7, 12, (x, y) => ((x + y) % 3 === 0 ? [PINK, CYAN, AMBER][(y >> 1) % 3]![4]! : COOL[4]!));
  s += glow(c, glowing);

  s += ring(c, sx, ringY, "front");
  // The sign over the door, and a strip of light under the canopy.
  s += neon(c, lettering([2, 6, 0, 4]), PINK, 56, podium + 4, { buzz: late });
  const strip = new Pix(30, 1);
  strip.rect(0, 0, 30, 1, "#fff");
  s += neon(c, strip, CYAN, 53, front + 6);
  // Beacons on the antenna and the shoulders.
  const red = new Pix(2, 2).rect(0, 0, 2, 2, RED[4]!);
  s += beacon(c, glow(c, red, sx - 1, 1), 2.4, 0) + beacon(c, glow(c, red, setX, shoulder - 2), 2.4, 1.2) + beacon(c, glow(c, red, 0, body - 2), 2.4, 0.6);
  // Rain: puddles on the sidewalk, holding the signs' light at night.
  if (p.look.rain) {
    const wet = new Pix(W, H);
    for (const [x, w] of [
      [12, 9],
      [37, 6],
      [70, 12],
      [114, 8],
    ] as const)
      for (let i = 0; i < w; i++) {
        const tint = on ? [PINK, CYAN, WARM, COOL][(x + i) % 4]![(i % 3) + 1]! : GLASS[6]!;
        wet.set(x + i, gy + 1, i === 0 || i === w - 1 ? CONCRETE[1]! : tint).set(x + i + 1, gy + 2, i < w - 2 ? (on ? tint : GLASS[5]!) : null);
      }
    s += on ? glow(c, wet, 0, 0, 'opacity="0.8"') : out(c, wet);
  }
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

// ---- the sidebar's crest: a sky lane over the tower -------------------------------------------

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
  // The courier's order box on the sidewalk by her stool, while she eats.
  const eating = part === "afternoon" || part === "night";
  if (eating) px.rect(60, gy - 9, 10, 9, (x, y) => ramp(TEAL, 0.9 - (y - gy + 9) / 12 - (x - 60) / 30, x, y)).rect(60, gy - 9, 10, 1, TEAL[4]!);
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


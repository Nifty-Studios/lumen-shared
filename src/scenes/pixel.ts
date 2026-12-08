// Pixel art for the pixel themes (Medieval, Cyberpunk). Shapes (polygons, ellipses, tapered strokes) are painted into
// a small canvas of square pixels, shaded with dithered color ramps and outlined the way pixel
// artists do it, then written out as SVG: one path per color, `u` drawing units per pixel and
// crisp edges, so the browser and react-native-svg draw the same pixels.

import { n } from "./kit";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The ordered-dither threshold (0..1) at a pixel: compare a 0..1 amount against it. */
export const threshold = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** Picks from a dark-to-light ramp at t (0..1), dithered on the pixel grid between its steps. */
export function ramp(colors: readonly string[], t: number, x: number, y: number): string {
  const v = Math.max(0, Math.min(1, t)) * (colors.length - 1);
  const i = Math.floor(v);
  return colors[Math.min(colors.length - 1, v - i > threshold(x, y) ? i + 1 : i)]!;
}

/** A solid color, or a color per pixel (null leaves the pixel as it was). */
export type Fill = string | ((x: number, y: number) => string | null);
export type Pt = [number, number];

/**
 * Light from the moon (upper left) over a part spanning the box: 1 at its lit top-left edge,
 * 0 in its shadowed bottom-right, for shading with `ramp`.
 */
export const lit = (x0: number, y0: number, w: number, h: number, sideways = 0.3) => (x: number, y: number) =>
  1.08 - ((y + 0.5 - y0) / h) * (1 - sideways) - ((x + 0.5 - x0) / w) * sideways;

/** Shades a part with a ramp, lit from the upper left over its box. */
export const shade = (colors: readonly string[], x0: number, y0: number, w: number, h: number, sideways = 0.3, lift = 0): Fill => {
  const l = lit(x0, y0, w, h, sideways);
  return (x, y) => ramp(colors, l(x, y) + lift, x, y);
};

function segDist(px: number, py: number, [ax, ay]: Pt, [bx, by]: Pt): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return [Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t];
}

export class Pix {
  readonly w: number;
  readonly h: number;
  readonly cells: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Array<string | null>(Math.max(0, w * h)).fill(null);
  }

  get(x: number, y: number): string | null {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.cells[y * this.w + x]! : null;
  }

  set(x: number, y: number, c: string | null) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[(y | 0) * this.w + (x | 0)] = c;
    return this;
  }

  /** Paints the pixels whose centres pass `inside`, within the box. */
  shape(x0: number, y0: number, x1: number, y1: number, inside: (px: number, py: number) => boolean, fill: Fill) {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, Math.ceil(x1)); x++)
        if (inside(x + 0.5, y + 0.5)) {
          const c = typeof fill === "string" ? fill : fill(x, y);
          if (c) this.cells[y * this.w + x] = c;
        }
    return this;
  }

  rect(x: number, y: number, w: number, h: number, fill: Fill) {
    return this.shape(x, y, x + w, y + h, (px, py) => px >= x && px < x + w && py >= y && py < y + h, fill);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, fill: Fill) {
    return this.shape(cx - rx, cy - ry, cx + rx, cy + ry, (px, py) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1, fill);
  }

  poly(pts: Pt[], fill: Fill) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return this.shape(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (px, py) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i]!;
        const [xj, yj] = pts[j]!;
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }, fill);
  }

  /** A stroke along `pts`, `w0` wide at the start and `w1` at the end (branches, tails, legs). */
  taper(pts: Pt[], w0: number, w1: number, fill: Fill) {
    const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]));
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    const pad = Math.max(w0, w1) / 2 + 1;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return this.shape(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, (px, py) => {
      let along = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [d, t] = segDist(px, py, pts[i]!, pts[i + 1]!);
        const k = (along + t * lens[i]!) / total;
        if (d <= (w0 + (w1 - w0) * k) / 2) return true;
        along += lens[i]!;
      }
      return false;
    }, fill);
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, fill: Fill) {
    return this.taper([[x0, y0], [x1, y1]], width, width, fill);
  }

  /** Draws another canvas onto this one with its top-left at (dx, dy), mirrored when `flip`. */
  stamp(other: Pix, dx: number, dy: number, flip = false) {
    for (let y = 0; y < other.h; y++)
      for (let x = 0; x < other.w; x++) {
        const c = other.cells[y * other.w + x];
        if (c) this.set(dx + (flip ? other.w - 1 - x : x), dy + y, c);
      }
    return this;
  }

  /**
   * Outlines what is drawn so far: every empty pixel touching a drawn one takes `color` (or a
   * color worked out from the pixel it touches, for a softer "selective" outline).
   */
  outline(color: string | ((inner: string) => string), diagonal = false) {
    const add: [number, number, string][] = [];
    const near: Pt[] = diagonal ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.cells[y * this.w + x]) continue;
        for (const [dx, dy] of near) {
          const c = this.get(x + dx, y + dy);
          if (c) {
            add.push([x, y, typeof color === "string" ? color : color(c)]);
            break;
          }
        }
      }
    for (const [x, y, c] of add) this.cells[y * this.w + x] = c;
    return this;
  }

  /** Recolors drawn pixels (night, a lit edge...). */
  map(fn: (c: string, x: number, y: number) => string | null) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.cells[y * this.w + x];
        if (c) this.cells[y * this.w + x] = fn(c, x, y);
      }
    return this;
  }

  /** Snow on everything that faces the sky: the top pixel of each column, and some below it. */
  snow(color: string, depth = 2, seed = 7) {
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let x = 0; x < this.w; x++)
      for (let y = 1; y < this.h; y++)
        if (this.cells[y * this.w + x] && !this.cells[(y - 1) * this.w + x]) {
          this.cells[y * this.w + x] = color;
          for (let k = 1; k < depth && y + k < this.h && r() < 0.7; k++) if (this.cells[(y + k) * this.w + x]) this.cells[(y + k) * this.w + x] = color;
        }
    return this;
  }

  /** The SVG: one path per color, `u` drawing units per pixel, top-left at (x, y). */
  svg(x: number, y: number, u: number, attrs = ""): string {
    // Runs of one color along each row, merged downward while the next row repeats them (same
    // columns, same color). The runs still open are kept by the column they start at: a row has at
    // most one run starting at each column, so no keys are built (big drawings have many runs).
    type Run = { x0: number; x1: number; y0: number; y1: number; c: string };
    const { w, h, cells } = this;
    const done: Run[] = [];
    const at: (Run | undefined)[] = new Array(w);
    let open: Run[] = [];
    for (let row = 0; row < h; row++) {
      const next: Run[] = [];
      const base = row * w;
      let col = 0;
      while (col < w) {
        const c = cells[base + col];
        if (!c) {
          col++;
          continue;
        }
        let end = col + 1;
        while (end < w && cells[base + end] === c) end++;
        const above = at[col];
        if (above && above.x1 === end && above.c === c) {
          above.y1 = row + 1;
          next.push(above);
        } else next.push({ x0: col, x1: end, y0: row, y1: row + 1, c });
        col = end;
      }
      // The runs that didn't go on into this row are finished.
      for (const r of open) {
        if (r.y1 === row) done.push(r);
        at[r.x0] = undefined;
      }
      for (const r of next) at[r.x0] = r;
      open = next;
    }
    done.push(...open);
    const byColor = new Map<string, string[]>();
    for (const r of done) {
      const list = byColor.get(r.c) ?? [];
      list.push(`M${r.x0} ${r.y0}h${r.x1 - r.x0}v${r.y1 - r.y0}h${r.x0 - r.x1}z`);
      byColor.set(r.c, list);
    }
    let s = "";
    for (const [c, d] of byColor) s += `<path d="${d.join("")}" fill="${c}"/>`;
    return `<g transform="translate(${n(x)} ${n(y)}) scale(${u})" shape-rendering="crispEdges"${attrs}>${s}</g>`;
  }
}

/** A tiny pixel glyph from rows of "#" (a z, a heart, a star), for sparkles and sleep. */
export function glyph(rows: string[], color: string, x: number, y: number, u: number, attrs = ""): string {
  const p = new Pix(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && p.set(i, j, color)));
  return p.svg(x, y, u, attrs);
}

// ---- helpers both pixel themes use ---------------------------------------------------------

/** A fixed pseudo-random number per pixel, for texture that doesn't crawl between redraws. */
export function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A fill that picks a ramp step per column from `x0` (a lit side and a shadow side). */
export const cols =
  (pal: readonly string[], x0: number, steps: readonly number[]): Fill =>
  (x) =>
    pal[steps[clampI(x - x0, 0, steps.length - 1)]!]!;

/** The same, per row from `y0`. */
export const rows =
  (pal: readonly string[], y0: number, steps: readonly number[]): Fill =>
  (_x, y) =>
    pal[steps[clampI(y - y0, 0, steps.length - 1)]!]!;

/** A sprite drawn as rows of characters, each standing for a colour in `key` (others are empty). */
export function grid(lines: readonly string[], key: Record<string, string>): Pix {
  const px = new Pix(Math.max(...lines.map((l) => l.length)), lines.length);
  lines.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      const c = key[line[x]!];
      if (c) px.set(x, y, c);
    }
  });
  return px;
}

/**
 * The delay that makes picture `i` of `n` show `i`-th in the round. `move` writes delays
 * negative (the round has already run that long), so picture i shows when its round reaches
 * the start again: after (n - i) / n of the period. Counting up instead plays them backwards
 * (the snowman came down a ball at a time).
 */
export const turnAt = (i: number, n: number, period: number) => (((n - i) % n) * period) / n;

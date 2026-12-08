// Spray paint for the Cyberpunk city's walls: throw-ups (fat bubble letters with an outline, a
// gradient fill, a stepped-out 3D edge, a shine and paint running down), quick tags and a
// stencil. Vector, not pixels: it is sprayed by hand over the pixel bricks, so it keeps its soft
// round edges, with a faint overspray round every line. The letters are made up, like the signs'
// letters, so no wall says anything.
//
// Colors come in already lit for the hour (the caller grades them); nothing here moves.

import { lin, n } from "./kit";

type Pt = readonly [number, number];

const k3 = (v: number) => +v.toFixed(3);

/** A smooth line through `pts` (Catmull-Rom, as Béziers), or straight from point to point when `sharp`. */
function line(pts: readonly Pt[], dx = 0, dy = 0, sharp = false): string {
  const P = pts.map(([x, y]) => [x + dx, y + dy] as const);
  let d = `M${n(P[0]![0])} ${n(P[0]![1])}`;
  if (sharp || P.length < 3) {
    for (const [x, y] of P.slice(1)) d += `L${n(x)} ${n(y)}`;
    return d;
  }
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)]!;
    const p1 = P[i]!;
    const p2 = P[i + 1]!;
    const p3 = P[Math.min(P.length - 1, i + 2)]!;
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d;
}

/** Made-up bubble letters, as the lines through a 10 x 14 box that a fat round stroke follows. */
const BUBBLES: { strokes: Pt[][]; sharp?: boolean }[] = [
  // A zig with its foot curled up.
  { strokes: [[[1.2, 2.6], [8.6, 2], [1.6, 12], [8, 12.2], [9.4, 9.6]]], sharp: true },
  // A loop with a post down its right side.
  {
    strokes: [
      [[8.4, 4.2], [5, 2], [1.6, 5.4], [2.4, 10.8], [6.2, 11.8], [8.4, 7.6]],
      [[8.6, 2.4], [8.8, 12.6]],
    ],
  },
  // A post with two arms off it.
  {
    strokes: [
      [[2, 12.6], [2, 1.6]],
      [[2.2, 7.6], [8.6, 2]],
      [[4.2, 6.4], [9.2, 12.6]],
    ],
    sharp: true,
  },
  // A tall post that comes round into a bowl.
  { strokes: [[[2, 1.4], [2, 12], [6, 12.6], [8.8, 9.6], [7.4, 6.4], [3, 6.8]]] },
  // A wave on a post.
  {
    strokes: [
      [[1, 4.2], [3.2, 1.4], [5.2, 4.8], [7.2, 1.4], [9.4, 4.2]],
      [[5.2, 5], [5.2, 12.6]],
    ],
  },
  // A curl that turns back on itself.
  { strokes: [[[8.6, 3], [5, 1.4], [1.6, 4.4], [5, 7.4], [8.8, 10], [5.6, 13], [1.6, 11.2]]] },
];

/** How the paint of a throw-up goes on: the fill (top to bottom), its outline, the 3D edge, the shine. */
export interface Spray {
  fill: readonly [string, string];
  outline: string;
  edge: string;
  shine: string;
}

/**
 * A throw-up: the made-up bubble letters `letters` side by side and overlapping, `size` units
 * tall with its top-left at (x, y), turned `tilt` degrees. Paint runs down from it at `drips`
 * (places along the word, 0..1). Returns its width as well, in units.
 */
export function throwUp(letters: readonly number[], x: number, y: number, size: number, tilt: number, spray: Spray, drips: readonly number[] = []): { svg: string; width: number } {
  const s = size / 15;
  const advance = 8;
  let d = "";
  letters.forEach((k, i) => {
    const glyph = BUBBLES[k % BUBBLES.length]!;
    // Each letter sits a little off the line, as sprayed.
    const lift = (((i * 37 + k * 11) % 5) - 2) * 0.32;
    for (const stroke of glyph.strokes) d += line(stroke, 1.8 + i * advance, 1.2 + lift, glyph.sharp);
  });
  const wide = letters.length * advance + 3.6;
  const body = 3.4;
  const fill = lin(0, 0.5, 0, 14.5, [
    [0, spray.fill[0]],
    [1, spray.fill[1]],
  ]);
  const round = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
  // Paint running down from the bottoms of the letters: outlined, ending in a drop.
  let run = "";
  let runEdge = "";
  for (const [i, at] of drips.entries()) {
    const dx = 1.8 + at * (wide - 3.6);
    const len = 1.6 + ((i * 7 + 3) % 5) * 0.7;
    const top = 13.2;
    runEdge += `<path d="M${n(dx)} ${top}v${n(len)}" stroke="${spray.outline}" stroke-width="1.7" ${round}/><circle cx="${n(dx)}" cy="${n(top + len + 0.3)}" r="1.15" fill="${spray.outline}"/>`;
    run += `<path d="M${n(dx)} ${top}v${n(len)}" stroke="${spray.fill[1]}" stroke-width="0.85" ${round}/><circle cx="${n(dx)}" cy="${n(top + len + 0.3)}" r="0.7" fill="${spray.fill[1]}"/>`;
  }
  const svg =
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt)}) scale(${k3(s)})">` +
    // Overspray: a soft haze round the whole piece.
    `<path d="${d}" stroke="${spray.outline}" stroke-width="${n(body + 5.6)}" opacity="0.14" ${round}/>` +
    // The 3D edge, stepped out down and to the right, and outlined.
    `<path d="${d}" transform="translate(1.4 1.2)" stroke="${spray.outline}" stroke-width="${n(body + 2.6)}" ${round}/>` +
    `<path d="${d}" transform="translate(1.4 1.2)" stroke="${spray.edge}" stroke-width="${n(body + 0.6)}" ${round}/>` +
    runEdge +
    // The letters: the outline, the fill, a broken shine along their upper left.
    `<path d="${d}" stroke="${spray.outline}" stroke-width="${n(body + 2.4)}" ${round}/>` +
    `<path d="${d}" stroke="${fill}" stroke-width="${body}" ${round}/>` +
    run +
    `<path d="${d}" transform="translate(-0.55 -0.75)" stroke="${spray.shine}" stroke-width="0.7" stroke-dasharray="1.3 4.6" opacity="0.85" ${round}/>` +
    `</g>`;
  return { svg, width: wide * s };
}

/** Made-up tags: one quick line each, through a 30 x 12 box. */
const TAGS: Pt[][] = [
  [[0, 9], [2.5, 2], [4.5, 9.5], [6.5, 4], [8.5, 8.5], [10.5, 2.5], [11.5, 9], [14.5, 5], [17.5, 8.5], [19.5, 1.5], [20.5, 9.5], [25.5, 5.5], [30, 7]],
  [[0, 6], [2, 1], [3.5, 10], [6, 3.5], [9.5, 8.5], [11.5, 2], [12.5, 10], [16.5, 4], [19.5, 9], [23, 3], [24.5, 8.5], [30, 4.5]],
  [[1, 10], [3, 1.5], [5, 10], [5.5, 5], [9, 5.5], [10.5, 1.5], [12, 10], [15, 3], [18, 3.5], [16.5, 10], [22, 6], [24, 2], [26, 9], [30, 8]],
];

/**
 * A tag: one quick line of paint, `scale` units to a unit of its 30 x 12 box, with its top-left at
 * (x, y); `width` is the line's width in units. A crown over it, an underline with an arrow.
 */
export function tag(which: number, x: number, y: number, scale: number, color: string, opts: { crown?: boolean; underline?: boolean; tilt?: number; width?: number; opacity?: number } = {}): string {
  let d = line(TAGS[which % TAGS.length]!);
  if (opts.underline) d += line([[-1, 12.6], [14, 13.6], [28.6, 11.4]]) + line([[26.4, 9.8], [29, 11.2], [26.8, 13.2]], 0, 0, true);
  if (opts.crown) d += line([[10.5, -1], [12, -4.6], [13.6, -1.6], [15.2, -5.6], [16.8, -1.6], [18.4, -4.6], [20, -1]], 0, 0, true);
  const w = (opts.width ?? 1.6) / scale;
  const alpha = opts.opacity === undefined ? "" : ` opacity="${k3(opts.opacity)}"`;
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(opts.tilt ?? 0)}) scale(${k3(scale)})" fill="none" stroke-linecap="round" stroke-linejoin="round"${alpha}>` +
    `<path d="${d}" stroke="${color}" stroke-width="${k3(w * 2.6)}" opacity="0.16"/>` +
    `<path d="${d}" stroke="${color}" stroke-width="${k3(w)}"/>` +
    `</g>`
  );
}

/** A stencil of a robot cat's face (ears, round eyes cut out, an aerial), `size` units across, top-left at (x, y). */
export function stencilCat(x: number, y: number, size: number, color: string, opacity = 1): string {
  const s = size / 12;
  const head = "M1 5.4L2.2 1.2L5 3.8H7L9.8 1.2L11 5.4Q12 10.6 6 12Q0 10.6 1 5.4Z";
  const eyes = "M3.2 7.2a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM6.3 7.2a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0Z";
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${k3(s)})" opacity="${k3(opacity)}">` +
    `<path d="${head}" fill="none" stroke="${color}" stroke-width="0.9" opacity="0.22"/>` +
    `<path d="${head}${eyes}" fill="${color}" fill-rule="evenodd"/>` +
    `<path d="M6 3.8V1.4" stroke="${color}" stroke-width="0.6"/><circle cx="6" cy="0.9" r="0.7" fill="${color}"/>` +
    `</g>`
  );
}

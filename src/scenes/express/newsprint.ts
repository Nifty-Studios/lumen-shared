import { ease } from "./story";
import { turn } from "./poses";

type Pen = CanvasRenderingContext2D;
type Point = readonly [number, number];
const pages = new Map<number, HTMLCanvasElement>();

// Print once per page. The reverse of a turning leaf is also the next
// spread's left page, so its engraving stays put when the leaf lands.
function print(index: number, art: HTMLImageElement) {
  const id = index % 8;
  const cached = pages.get(id);
  if (cached) return cached;
  const sheet = document.createElement("canvas");
  sheet.width = 240;
  sheet.height = 384;
  const ink = sheet.getContext("2d")!;
  ink.fillStyle = "#b49e86";
  ink.fillRect(0, 0, 240, 384);
  ink.fillStyle = "#504238";
  ink.textAlign = "center";
  ink.font = "bold 24px Georgia";
  if (id % 2 === 0) ink.font = "bold 23px Georgia";
  ink.fillText(["River news", "The chronicle", "The city", "Evening post"][id % 4]!, 120, 29, 216);
  ink.fillRect(10, 36, 220, 3);
  ink.fillRect(10, 42, 220, 1);
  const top = 58 + (id % 3) * 67,
    left = id % 2 ? 86 : 10;
  ink.fillStyle = "#796854";
  ink.fillRect(left, top, 142, 84);
  ink.fillStyle = "#c2aa8a";
  ink.fillRect(left + 3, top + 3, 136, 60);
  // Print the river or the Houses of Parliament in the same ink as the type.
  ink.save();
  ink.globalCompositeOperation = "luminosity";
  const [leftEdge, high, w, h] = [
    [966, 264, 233, 123],
    [726, 435, 323, 136],
    [545, 353, 183, 96],
    [692, 226, 195, 82],
  ][id % 4]! as [number, number, number, number];
  ink.drawImage(art, leftEdge, high, w, h, left + 3, top + 3, 136, 65);
  ink.restore();
  ink.fillStyle = "#643f2444";
  for (let line = 0; line < 32; line++) ink.fillRect(left + 3, top + 3 + line * 2, 136, 0.7);
  ink.fillStyle = "#68574b";
  for (let col = 0; col < 3; col++)
    for (let i = 0; i < 63; i++) {
      const y = 51 + i * 5,
        x = 11 + col * 75;
      if (y > top - 6 && y < top + 90 && x >= left && x < left + 142) continue;
      const width = 66 - ((i * 17 + col * 7 + id) % 6) - (i % 9 === 8 ? 19 : 0);
      if (i % 13 === 0) ink.fillRect(x, y, width, 3.5);
      else
        for (let k = 0; k < width; k += 3) {
          const bits = (i * 37 + k * 7 + id + col * 3) % 11;
          if (bits > 0) ink.fillRect(x + k, y + (bits % 2) * 0.65, 2.55, bits > 5 ? 2.9 : 1.85);
        }
    }
  ink.fillRect(9, 371, 221, 1);
  pages.set(id, sheet);
  return sheet;
}

// A sheet curls from the pinched lower edge. The top lags, then
// overshoots slightly. All leaves share the fixed centre crease.
export function leaf(u: number, v: number, phase: number, t: number): Point {
  // Bilinear sampling in sheet space, then interpolate the adjacent Blender poses.
  const p = Math.max(0, Math.min(1, phase)) * 16;
  const k = Math.min(15, Math.floor(p));
  const i = Math.min(4, Math.floor(5*u)), j = Math.min(3, Math.floor(4*v));
  const a = 5*u-i, b = 4*v-j;
  const component = (data: number[], axis:number) => {
    const n = 2*(6*j+i)+axis;
    return (1-b)*((1-a)*data[n]!+a*data[n+2]!) + b*((1-a)*data[n+12]!+a*data[n+14]!);
  };
  const offset = (axis:number) => (1-p+k)*component(turn[k]!,axis)+(p-k)*component(turn[k+1]!,axis);
  const ripple = Math.sin(t*2.8+v*5+u)*1.9*u*(1-v);
  return [1222+99*v+offset(0)+ripple,534+173*v+offset(1)+ripple];
}

function sheet(c: Pen, phase: number, t: number, id: number, art: HTMLImageElement, back?: number) {
  const front = print(id, art);
  const verso = back === undefined ? front : print(back, art);
  // A fine strip grid follows the changing tangent across the fold.
  const rows = phase === 0 || phase === 1 ? 4 : 12,
    cols = 10;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = i / cols,
        v = j / rows;
      const [x, y] = leaf(u, v, phase, t),
        [a, b] = leaf(u + 1 / cols, v, phase, t),
        [d, e] = leaf(u, v + 1 / rows, phase, t);
      // Use the local surface normal. A twisted page can show both sides
      // at once as its top corner trails the hand across the spine.
      const reverse = (a - x) * (e - y) - (b - y) * (d - x) < 0;
      const image = reverse ? verso : front;
      const w = image.width / cols,
        h = image.height / rows;
      c.save();
      c.transform((a - x) / w, (b - y) / w, (d - x) / h, (e - y) / h, x, y);
      if (reverse) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      c.drawImage(image, (reverse ? cols - 1 - i : i) * w, j * h, w, h, -0.8, -0.9, w + 1.6, h + 1.8);
      c.fillStyle = `rgba(48,28,18,${0.08 + 0.18 * (1 - u) ** 3 + 0.14 * v + 0.12 * Math.sin(phase * Math.PI + u * 2)})`;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
}

export function newspaper(c: Pen, phase: number, edition: number, t: number, art: HTMLImageElement) {
  const n = edition * 2;
  for (const side of [0, 1]) {
    const edge = leaf(1, 0, side, t);
    c.beginPath();
    c.moveTo(1222, 534);
    c.lineTo(...edge);
    c.lineTo(...leaf(1, 1, side, t));
    c.lineTo(1321, 707);
    c.closePath();
    c.lineJoin = "round";
    c.lineWidth = 5;
    c.strokeStyle = "#745945";
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = "#dec5a4";
    c.stroke();
    c.fillStyle = "#ae9276";
    c.fill();
  }
  sheet(c, 1, t, n, art);
  sheet(c, 0, t, phase > 0 ? n + 3 : n + 1, art);
  if (phase > 0 && phase < 1) {
    c.save();
    const shade = Math.sin(phase * Math.PI);
    c.translate(0, 8 * shade);
    c.beginPath();
    c.moveTo(1222, 534);
    c.lineTo(...leaf(1, 0, phase, t));
    c.lineTo(...leaf(1, 1, phase, t));
    c.lineTo(1321, 707);
    c.fillStyle = `rgba(43,24,18,${shade * 0.32})`;
    c.fill();
    c.restore();
    sheet(c, phase, t, n + 1, art, n + 2);
  }
  // Place the painted glove around the far edge, matching the angle
  // of that leaf. Its weight stays on the stack throughout the turn.
  const [x, y] = leaf(1, 0.56, 1, t);
  c.save();
  c.translate(x, y);
  c.rotate(-0.1);
  c.translate(-1249, -622);
  const fingertips = new Path2D(
    "M1248 619Q1242 620 1244 627L1259 632Q1249 632 1251 643L1263 645Q1253 646 1257 654L1268 656Q1261 661 1271 669Q1285 669 1285 661L1277 662Q1293 655 1284 652L1271 654Q1290 646 1281 645L1267 645Q1284 641 1275 637L1262 633Q1276 637 1272 629Z",
  );
  c.clip(fingertips);
  c.drawImage(art, 1240, 615, 52, 60, 1240, 615, 52, 60);
  c.restore();
}

// Release the turned corner, then slide back over the new spread.
export function pinch(phase: number, t: number): Point {
  const retreat = ease((phase - 0.72) / 0.28);
  const [x, y] = leaf(1, 0.72, Math.min(0.75, phase), t);
  const [rx, ry] = leaf(1, 0.72, 0, t);
  const lift = Math.sin(phase * Math.PI);
  return [
    x + (rx - x) * retreat + 23 + 17 * lift,
    y + (ry - y) * retreat + 18 + 6 * lift - 17 * Math.sin(retreat * Math.PI),
  ];
}

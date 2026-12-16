import { ease } from "./story";

type Pen = CanvasRenderingContext2D;
type Point = readonly [number, number];
const pages = new Map<number, HTMLCanvasElement>();

// Print once per page. The reverse of a turning leaf is also the next
// spread's left page, so its engraving stays put when the leaf lands.
function print(index: number) {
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
  if (id % 2 === 0) ink.font = "bold 16px Georgia";
  ink.fillText(["RIVER NEWS", "The Chronicle", "THE CITY", "Evening Post"][id % 4]!, 120, 29, 216);
  ink.fillRect(10, 36, 220, 3);
  ink.fillRect(10, 42, 220, 1);
  const top = 58 + (id % 3) * 67,
    left = id % 2 ? 86 : 10;
  ink.fillStyle = "#796854";
  ink.fillRect(left, top, 142, 84);
  ink.fillStyle = "#c2aa8a";
  ink.fillRect(left + 3, top + 3, 136, 60);
  // Small woodcuts of the river and the skyline.
  for (let i = 0; i < 21; i++) {
    const h = 10 + ((i * 17 + id * 19) % 39);
    ink.fillStyle = "#594839";
    ink.fillRect(left + 4 + i * 6.4, top + 62 - h, 7, h);
    ink.fillStyle = "#cbb598";
    ink.fillRect(left + 6 + i * 6.4, top + 66 - h, 2, 4);
    ink.fillRect(left + 6 + i * 6.4, top + 65 + (i % 4) * 4, 5, 1);
  }
  ink.fillStyle = "#68574b";
  for (let col = 0; col < 3; col++)
    for (let i = 0; i < 63; i++) {
      const y = 51 + i * 5,
        x = 11 + col * 75;
      if (y > top - 6 && y < top + 90 && x >= left && x < left + 142) continue;
      ink.fillRect(x, y, 66 - ((i * 17 + col * 7 + id) % 9) - (i % 9 === 8 ? 19 : 0), i % 13 === 0 ? 3.8 : 2);
    }
  ink.fillRect(9, 371, 221, 1);
  pages.set(id, sheet);
  return sheet;
}

// A sheet curls from the pinched lower edge. The top lags, then
// overshoots slightly. All leaves share the fixed centre crease.
export function leaf(u: number, v: number, phase: number, t: number): Point {
  const lift = Math.sin(phase * Math.PI);
  const a = Math.PI * (phase + lift * ((v - 0.65) * 0.24 + (1 - u) * 0.19));
  const curl = Math.sin(a),
    side = Math.cos(a);
  const ripple = (Math.sin(t * 2.8 + v * 5 + u) * 2.5 + Math.sin(t * 1.7 + side) * 2) * u * (1 - v);
  return [
    1222 + 99 * v + u * ((side < 0 ? 48 : 58) * side - 24 * curl) + ripple,
    534 + 173 * v + u * (-20 * side - curl * (43 - 19 * v) + ripple) + Math.sin(u * Math.PI) * 4,
  ];
}

function sheet(c: Pen, phase: number, t: number, id: number, reverse = false) {
  const image = print(id);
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

export function newspaper(c: Pen, phase: number, edition: number, t: number) {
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
  sheet(c, 1, t, n, true);
  sheet(c, 0, t, phase > 0 ? n + 3 : n + 1);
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
    sheet(c, phase, t, phase < 0.5 ? n + 1 : n + 2, phase >= 0.5);
  }
  // Thumb and fingertips of the far hand wrap around the stacked leaves.
  const [x, y] = leaf(1, 0.64, 1, t);
  c.save();
  c.translate(x, y);
  c.rotate(-0.48);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    const start = i === 0 ? -4 : -7;
    c.moveTo(start, i * 8);
    c.quadraticCurveTo(20 - i * 1.6, i * 8 - 4, 19 - i * 1.6, i * 8 + 3);
    c.quadraticCurveTo(20 - i * 1.6, i * 8 + 8, start, i * 8 + 8);
    c.closePath();
    const glove = c.createLinearGradient(0, i * 8, 0, i * 8 + 8);
    glove.addColorStop(0, "#ecd5bb");
    glove.addColorStop(0.42, "#c9b299");
    glove.addColorStop(1, "#876e5b");
    c.fillStyle = glove;
    c.fill();
    c.strokeStyle = "#715242";
    c.lineWidth = 1.2;
    c.stroke();
  }
  c.restore();
}

// Release the turned corner, then slide back over the new spread.
export function pinch(phase: number, t: number): Point {
  const retreat = ease((phase - 0.72) / 0.28);
  const [x, y] = leaf(1, 0.72, Math.min(0.75, phase), t);
  const [rx, ry] = leaf(1, 0.72, 0, t);
  const lift = Math.sin(phase * Math.PI);
  return [x + (rx - x) * retreat + 23 + 17 * lift, y + (ry - y) * retreat + 18 + 6 * lift - 17 * Math.sin(retreat * Math.PI)];
}

import { dayPart, rng, type SceneLook } from "../kit";
import { glow, traffic } from "./traffic";

type Pen = CanvasRenderingContext2D;
const rand = rng(1893);
const drops = Array.from({ length: 420 }, () => ({ x: rand(), y: rand(), speed: rand() + 0.6 }));
const pane = new Path2D();
pane.roundRect(426, 134, 993, 440, 63);

function box(c: Pen, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

// Light pools follow the gas lamps on the quay and the glass station roof.
const lamps = [
  [474, 402],
  [540, 405],
  [646, 403],
  [747, 404],
  [879, 404],
  [965, 402],
  [1068, 454],
  [1094, 457],
  [1130, 463],
  [1169, 472],
  [1200, 475],
  [1245, 422],
  [1270, 445],
  [1312, 490],
  [1352, 494],
  [1387, 499],
] as const;
function river(c: Pen, t: number, night: number) {
  for (let i = 0; i < 220; i++) {
    const p = drops[i]!;
    const x = 866 + 492 * p.x;
    const shore = 455 + Math.max(0, x - 1016) * 0.17;
    const y = shore + (571 - shore) * p.y;
    if (x < 965 && y > 508 + (x - 866) * 0.55) continue;
    const phase = t * (1 + p.speed) + i * 29;
    const glint = 0.5 + 0.5 * Math.sin(phase);
    c.fillStyle = `rgba(208,222,235,${(0.35 - night * 0.2) * glint})`;
    c.fillRect(x + 3 * Math.sin(phase * 0.7), y, 2 + p.y * 7, 0.8);
  }
  for (const x of [880, 892, 942, 1055, 1080, 1092, 1132, 1140, 1171, 1204, 1255, 1312, 1354]) {
    const shore = 458 + Math.max(0, x - 1016) * 0.17;
    for (let i = 0; i < 15; i++) {
      const a = t * 2.7 + x + i * 5;
      const length = (0.6 + 0.4 * Math.cos(a)) * (3 + i * 0.45);
      c.fillStyle = `rgba(255,190,108,${(0.28 + night * 0.3) * (1 - i / 17)})`;
      c.fillRect(x - length / 2 + Math.sin(a * 0.67) * 3, shore + i * 6, length, 1.4);
    }
  }
}

export function city(c: Pen, look: SceneLook, t: number, img: HTMLImageElement) {
  const night = 1 - look.daylight;
  const hour = dayPart(look);
  c.save();
  c.clip(pane);
  const shade = c.createLinearGradient(0, 135, 0, 580);
  shade.addColorStop(0, `rgba(9,16,45,${night * 0.85})`);
  shade.addColorStop(1, `rgba(9,14,36,${night * 0.54})`);
  c.fillStyle = shade;
  c.fillRect(420, 130, 1010, 450);
  if (hour === "golden" || hour === "morning") {
    const sun = c.createRadialGradient(hour === "golden" ? 1220 : 616, 262, 0, hour === "golden" ? 1220 : 616, 262, 540);
    sun.addColorStop(0, hour === "golden" ? "#ff923980" : "#ffb18b66");
    sun.addColorStop(1, "#fcb67900");
    c.fillStyle = sun;
    c.fillRect(420, 130, 1010, 450);
  }
  box(c, `rgba(37,43,59,${(look.clouds ?? 0) * 0.27 + (look.storm ? 0.23 : 0)})`, 420, 130, 1010, 450);
  if (night > 0.15) {
    c.save();
    c.globalAlpha = night;
    for (const [x, y] of lamps) {
      glow(c, x, y, y < 420 ? 8 : 12, hour === "midnight" ? 0.28 : 0.48);
    }
    glow(c, 1141, 291, 42, 0.6);
    const clock = new Date();
    for (const x of [1131, 1154]) {
      c.fillStyle = "#f7cb82bf";
      c.beginPath();
      c.ellipse(x, 291, 6, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#624337";
      c.lineWidth = 0.65;
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        c.beginPath();
        c.moveTo(x + Math.sin(a) * 4.8, 291 + Math.cos(a) * 6.5);
        c.lineTo(x + Math.sin(a) * 5.8, 291 + Math.cos(a) * 7.7);
        c.stroke();
      }
      c.lineWidth = 1.05;
      for (const a of [clock.getMinutes() / 60, (clock.getHours() + clock.getMinutes() / 60) / 12]) {
        c.beginPath();
        c.moveTo(x, 291);
        c.lineTo(x + Math.sin(a * 2 * Math.PI) * 4, 291 - Math.cos(a * 2 * Math.PI) * 6);
        c.stroke();
      }
    }
    c.restore();
  }
  const wind = look.wind ?? 0.25;
  river(c, t, night);
  traffic(c, img, look, t);
  if (hour === "golden" || hour === "morning") box(c, "#ffa66410", 420, 130, 1010, 450);
  if (look.storm) box(c, "#20263c26", 420, 130, 1010, 450);
  if (look.fog) {
    box(c, `rgba(176,175,181,${look.fog * 0.54})`, 420, 130, 1010, 450);
    for (let i = 0; i < 4; i++) {
      const x = 480 + 280 * i + Math.sin(t * 0.1 + i) * 140;
      const bank = c.createRadialGradient(x, 401, 0, x, 401, 245);
      bank.addColorStop(0, `rgba(205,201,195,${look.fog * 0.46})`);
      bank.addColorStop(1, "#aeadb400");
      c.fillStyle = bank;
      c.fillRect(x - 245, 150, 490, 450);
    }
  }
  if (look.rain || look.snow) {
    const count = Math.round(95 + (look.intensity ?? 0.5) * 310);
    c.lineCap = "round";
    for (let depth = 0; depth < 3; depth++) {
      const near = depth / 2;
      c.strokeStyle = look.snow ? `rgba(242,245,254,${0.51 + near * 0.37})` : `rgba(211,218,236,${0.16 + near * 0.17})`;
      c.lineWidth = look.snow ? 1.2 + near * 1.7 : 0.5 + near * 0.48;
      c.beginPath();
      for (let i = depth; i < count; i += 3) {
        const { x, y, speed } = drops[i]!;
        const u = (y + t * speed * (look.snow ? 0.071 : 0.78) * (0.75 + near * 0.55)) % 1;
        const a = 408 + ((x + 2 - u * wind * 0.17 + Math.sin(u * 6 + x * 67) * (look.snow ? 0.02 : 0)) % 1) * 1040;
        const b = 126 + u * 460;
        const length = look.snow ? 0.45 : (7 + near * 8) * speed;
        c.moveTo(a, b);
        c.lineTo(a - length * wind * 0.38, b + length);
      }
      c.stroke();
    }
    if (look.rain) rainGlass(c, t, count);
    if (look.snow) {
      c.fillStyle = `rgba(215,224,237,${0.65 - night * 0.31})`;
      c.fill(snowCaps);
      c.strokeStyle = `rgba(248,248,255,${0.78 - night * 0.33})`;
      c.lineWidth = 1.5;
      c.stroke(snowRidges);
    }
  }
  c.restore();
}

// The front roofs are close enough to catch a visible dusting. Leave
// channels between the roof tiles and break the snow around the stacks.
const snowCaps = new Path2D(
  "M486 491L541 496 567 521 531 525Z M567 491L608 488 633 513 590 516Z M713 516L750 511 784 536 756 540Z M774 508L827 504 856 524 792 532Z M472 569Q532 567 579 572T763 570Q832 568 923 572T1159 570Q1270 568 1375 572V578H472Z",
);
const snowRidges = new Path2D(
  "M427 417L814 415 M479 496L486 491 542 496 M568 491L608 488 641 514 M717 516L750 510 M777 508L830 503 851 522 M1200 411Q1213 373 1258 386L1282 389 M1238 430Q1250 397 1295 412 M1274 453L1284 444 1310 443 M1334 442L1350 441 1365 459",
);

function rainGlass(c: Pen, t: number, count: number) {
  // Surface tension holds the little beads still. Heavier drops accelerate
  // intermittently and leave a thin track that catches the light.
  for (let i = 0; i < count; i++) {
    const d = drops[i]!;
    const sliding = i % 5 === 0;
    const r = sliding ? d.speed * 1.32 : d.speed * 0.68;
    const clock = t * d.speed * 0.027 + d.y;
    const u = sliding ? (clock - 0.038 * Math.sin(clock * Math.PI * 8)) % 1 : d.y;
    const x = 427 + d.x * 991 + (sliding ? Math.sin(21 * u + i) * 1.6 : 0);
    const y = 128 + u * 452;
    if (sliding) {
      c.lineWidth = r * 0.85;
      c.strokeStyle = "#c6dbfe3f";
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 1, y - 8, x - 1, y - 22 * d.speed);
      c.stroke();
    }
    c.fillStyle = "#121b3270";
    c.beginPath();
    c.ellipse(x, y, r, r * (sliding ? 1.85 : 1.23), 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#f6f4eacc";
    c.beginPath();
    c.ellipse(x - r * 0.3, y - r * 0.58, r * 0.52, r * 0.65, 0, 0, Math.PI * 2);
    c.fill();
  }
}

import type { ReaderStory } from "./story";
type Pose = ReturnType<ReaderStory["pose"]>;
type Brush = CanvasRenderingContext2D;

// Paint at the same scale as the carriage illustration. At portrait distance
// the lashes and the lip contour should have the same edges as the eyebrow.
let paint: Brush | undefined;
function layer() {
  if (!paint) {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 72;
    paint = canvas.getContext("2d")!;
    paint.translate(-1390, -388);
  }
  paint.clearRect(1390, 388, 48, 72);
  return paint;
}

function fill(c: Brush, path: string, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.fill(new Path2D(path));
}

function wash(c: Brush, x: number, y: number, w: number, h: number, ink: string, centre = 0) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const shade = c.createRadialGradient(0, 0, centre, 0, 0, 1);
  shade.addColorStop(0, ink);
  shade.addColorStop(1, ink.slice(0, 7) + "00");
  c.fillStyle = shade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function eyelid(c: Brush, { blink, glance }: Pose) {
  // Keep the painted eye for the resting pose. The lid travels over the
  // iris. Its outer corner sits higher because her head is inclined.
  const look = glance * (1 - blink);
  c.save();
  // Cover the resting lash tips as well as the iris. Leave the bridge of
  // the nose and the brow outside the paint.
  wash(c, 1402.8, 409, 4.9, 4, "#b76b49", 0.72);
  wash(c, 1416, 398, 5.7, 4.8, "#a05c3b", 0.63);
  wash(c, 1410, 396.6, 9, 3.8, "#9d5637", 0.57);
  wash(c, 1409.5, 406, 12, 9.6, "#b56a49", 0.69);
  wash(c, 1416, 401, 6.7, 6.7, "#b36946", 0.59);
  wash(c, 1404.5, 402, 4.8, 5.8, "#955035", 0.56);
  wash(c, 1409, 401.5, 11, 8.2, "#883f28a8");
  const crease = blink * 1.7 - look * 1.4;
  const inner = 409.2 + blink * 0.8 - 4.4 * look;
  const outer = 398.5 + blink * 4.5 + 1.2 * look;
  const h1 = 407.8 + blink * 4.3 - 7.8 * look;
  const h2 = 402.3 + blink * 7.6 - 4.8 * look;
  const top = `M1402 ${inner} C1406 ${h1} 1414 ${h2} 1418 ${outer}`;
  const bottom = `M1402 ${inner} C1406 ${412.1 - look * 3.2} 1414 ${409.9 - look * 4.8} 1418 ${outer}`;
  wash(c, 1409.5, 408 + blink * 2 - look * 3, 9.5, 5.5, "#662e1db0");
  const lid = c.createLinearGradient(1408, 395 + crease, 1410, 410 + crease);
  lid.addColorStop(0, "#894329");
  lid.addColorStop(0.34, "#b66b47");
  lid.addColorStop(0.68, "#ad5e3d");
  lid.addColorStop(1, "#7b3a22");
  fill(c, top + ` Q1418 ${391 + crease} 1404 ${396 + crease} Q1400 ${398 + crease} 1402 ${inner}`, lid);
  wash(c, 1408, 399 + crease, 7.7, 3.6, "#d78b5c5f");
  // As the lid unfolds, the crease shortens and fades from the inside.
  const fold = inner - 1 - 7 * blink;
  fill(
    c,
    `M1403 ${fold} Q1397 ${389 + crease + blink * 3} 1417 ${396 + crease} Q1400 ${391.4 + crease + blink * 2.7} 1403 ${fold}`,
    `rgba(84,38,25,${0.56 - 0.27 * blink})`,
  );
  if (blink < 1) {
    c.save();
    const opening = new Path2D(
      top +
        ` C1414 ${409.9 - look * 4.8} 1406 ${412.1 - look * 3.2} 1402 ${inner}`,
    );
    c.clip(opening);
    c.fillStyle = "#bd8761";
    c.fillRect(1401, 395, 19, 20);
    const x = 1409.6 - 1.55 * glance,
      y = 407.4 - 5.1 * glance;
    c.fillStyle = "#2d150e";
    c.beginPath();
    c.ellipse(x, y, 4.35, 5.4, 0, 0, Math.PI * 2);
    c.fill();
    wash(c, x + 1.4, y + 1.8, 3.1, 2.8, "#975328");
    wash(c, x - 0.6, y - 0.4, 3.1, 4, "#0e0807", 0.65);
    wash(c, x - 1.2, y - 0.1, 0.96, 0.96, "#f3c592", 0.38);
    c.restore();
    c.strokeStyle = "#61301db3";
    c.lineWidth = 0.58;
    c.stroke(new Path2D(bottom));
  }
  // The foreshortened lash line gathers at the outer third of the lid.
  const lashes = `M1399.4 ${inner + 0.25} Q1401 ${inner - 0.1} 1402 ${inner - 0.7} C1406 ${h1 - 1.15} 1414 ${h2 - 1.65} 1419.8 ${outer - 2} C1416 ${h2 + 0.72} 1406 ${h1 + 2.7} 1399.4 ${inner + 0.25}`;
  fill(c, lashes, "#1b0d0a");
  for (const u of [0.36, 0.55, 0.71, 0.81]) {
    const v = 1 - u;
    const x = 1402 * v ** 3 + 3 * 1406 * u * v * v + 3 * 1414 * u * u * v + 1418 * u ** 3;
    const y = inner * v ** 3 + 3 * h1 * u * v * v + 3 * h2 * u * u * v + outer * u ** 3;
    const tip = 3.5 - 1.75 * look - 0.3 * blink;
    fill(c, `M${x - 0.7} ${y - 0.4} q0.2 1.9 -2.65 ${tip} q2.95 -0.3 3.65 ${-tip - 0.5}`, "#22110de6");
  }
  c.restore();
}

export function expression(c: Brush, pose: Pose) {
  const { glance, blink } = pose;
  if (!glance && !blink) return;
  const brush = layer();
  eyelid(brush, pose);
  c.save();
  c.globalAlpha = Math.min(1, Math.max(blink, glance) * 3.5);
  c.drawImage(brush.canvas, 1390, 388);
  c.restore();
}

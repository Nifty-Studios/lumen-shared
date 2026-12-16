import { dayPart, rng, type SceneLook } from "../kit";

type Pen = CanvasRenderingContext2D;
const rand = rng(1893);
const drops = Array.from({ length: 420 }, () => ({ x: rand(), y: rand(), speed: rand() + 0.6 }));
const pane = new Path2D();
pane.roundRect(426, 134, 993, 440, 63);

function box(c: Pen, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

export function steam(c: Pen, x: number, y: number, t: number, drift: number, size: number) {
  c.save();
  for (let i = 0; i < 14; i++) {
    const u = (t * 0.32 + i / 14) % 1;
    const r = size * (0.19 + u * 0.8);
    c.fillStyle = `rgba(232,221,209,${0.23 * (1 - u)})`;
    c.beginPath();
    c.arc(x + u * drift + Math.sin(u * 9 + t * 2) * r * 0.65, y - u * size * 4, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function railway(c: Pen, t: number) {
  c.save();
  c.beginPath();
  c.rect(425, 335, 387, 83);
  c.clip();
  const x = 425 + ((t + 7) % 33) * 39;
  for (let i = 1; i <= 5; i++) {
    const left = x - 62 - i * 65;
    box(c, "#201e25", left, 397, 62, 17);
    box(c, "#804538", left, 400, 62, 11);
    box(c, "#594945", left + 3, 395, 56, 2);
    for (let j = 0; j < 8; j++) box(c, "#ffd18b", left + 4 + j * 7, 401, 4, 6);
    box(c, "#201d24", left + 5, 414, 11, 4);
    box(c, "#201d24", left + 45, 414, 11, 4);
  }
  box(c, "#201d24", x - 62, 401, 56, 12);
  box(c, "#201d24", x - 64, 394, 20, 13);
  box(c, "#ffc471", x - 60, 397, 6, 7);
  box(c, "#151721", x - 19, 391, 6, 11);
  box(c, "#271d23", x - 21, 390, 10, 3);
  box(c, "#a7623d", x - 62, 410, 60, 2);
  box(c, "#ffe798", x - 6, 405, 4, 4);
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.arc(x - 12 - i * 11, 413, 5, 0, Math.PI * 2);
    c.fillStyle = "#1d1820";
    c.fill();
    c.strokeStyle = "#985c38";
    c.lineWidth = 1;
    c.stroke();
  }
  steam(c, x - 16, 389, t, -125, 14);
  c.restore();
}

function traffic(c: Pen, t: number) {
  railway(c, t);
  // Tug and wake on the Thames.
  const x = 1450 - ((t + 21) % 70) * 12;
  if (x > 840) {
    const y = 464 + (x - 840) * 0.156;
    for (let i = 1; i < 16; i++) box(c, "#e5e4dd77", x + 18 + i * 5, y + Math.sin(i + t * 3) * i * 0.37, 5, 1);
    box(c, "#29252a", x - 16, y - 6, 41, 7);
    box(c, "#442f27", x - 21, y - 9, 48, 4);
    box(c, "#ac8251", x - 7, y - 16, 13, 7);
    box(c, "#362928", x - 9, y - 18, 17, 2);
    box(c, "#ffe096", x - 5, y - 15, 5, 4);
    box(c, "#3a2926", x + 10, y - 22, 5, 14);
    steam(c, x + 13, y - 23, t, 27, 6);
  }
  // Mooring fins, ribbed envelope and gondola.
  c.save();
  c.translate(330 + ((t + 37) % 123) * 10, 206 + 13 * Math.sin(t / 10));
  c.fillStyle = "#463638";
  c.fill(new Path2D("M-41 0L-66 -23L-62 0L-66 19Z"));
  const skin = c.createLinearGradient(0, -18, 0, 18);
  skin.addColorStop(0, "#d79960");
  skin.addColorStop(0.42, "#846455");
  skin.addColorStop(1, "#292737");
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(0, 0, 57, 18, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#392d32";
  c.lineWidth = 2;
  c.stroke();
  for (let i = -4; i <= 4; i++) {
    c.beginPath();
    c.ellipse(11 * i, 0, 4, 18 * Math.sqrt(1 - (i * 0.2) ** 2), 0, -Math.PI / 2, Math.PI / 2);
    c.stroke();
  }
  box(c, "#362226", -20, 18, 36, 6);
  box(c, "#ffca75", -14, 20, 19, 2);
  c.restore();
}

export function city(c: Pen, look: SceneLook, t: number) {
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
    for (let i = 0; i < 114; i++) {
      const p = drops[i]!;
      if ((hour === "midnight" && i % 3) || Math.sin(t * 0.34 + i * 3.73) > 0.97) continue;
      box(c, i % 3 ? "#ffb562" : "#ffe5a6", 438 + p.x * 940, 359 + p.y * 50, 2, 3);
    }
    const glow = c.createRadialGradient(1137, 291, 7, 1137, 291, 35);
    glow.addColorStop(0, "#ffc55d88");
    glow.addColorStop(1, "#ffc45d00");
    c.fillStyle = glow;
    c.fillRect(1100, 256, 76, 72);
    const clock = new Date();
    for (const x of [1130, 1154]) {
      c.fillStyle = "#f7cb82";
      c.beginPath();
      c.ellipse(x, 291, 6, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#473539";
      c.lineWidth = 1.3;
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
  steam(c, 1294, 258, t, -40 - wind * 92, 17);
  steam(c, 1332, 333, t + 2, -37 - wind * 65, 12);
  steam(c, 728, 280, t + 1, -35 - wind * 80, 10);
  for (let i = 0; i < 64; i++) {
    const p = drops[i]!;
    box(c, i % 3 ? "#e6edfc55" : "#ffba6c88", 962 + p.x * 190 + 4 * Math.sin(t * 2 + i), 465 + p.y * 109, 1 + Math.floor(p.speed * 5), 1);
  }
  traffic(c, t);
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
    c.strokeStyle = look.snow ? "#faf6efcf" : "#dddffe70";
    c.lineWidth = look.snow ? 2.8 : 1.3;
    c.beginPath();
    for (const { x, y, speed } of drops.slice(0, count)) {
      const u = (y + t * speed * (look.snow ? 0.094 : 1.05)) % 1;
      const a = 408 + ((x + 2 - u * wind * 0.17 + Math.sin(u * 6 + x * 67) * (look.snow ? 0.02 : 0)) % 1) * 1040;
      const b = 126 + u * 460;
      c.moveTo(a, b);
      c.lineTo(a - (look.snow ? 1 : 4 * wind), b + (look.snow ? 2 : 13 * speed));
    }
    c.stroke();
    if (look.rain)
      for (const d of drops.slice(0, 85)) {
        const x = 428 + d.x * 990,
          y = 135 + ((d.y + t * 0.024 * d.speed) % 1) * 430;
        box(c, "#12121a70", x, y, 3, 5);
        box(c, "#efe9e4b0", x, y, 1, 3);
      }
    if (look.snow) {
      box(c, "#ebe9e3be", 425, 566, 990, 12);
      box(c, "#ebe9e3af", 426, 417, 380, 3);
      c.strokeStyle = "#f5f4fad9";
      c.lineWidth = 3;
      c.stroke(
        new Path2D(
          "M478 507L522 493 578 494 615 483 645 485 M715 530L768 508 826 505 M1215 441 Q1241 374 1299 394 M1279 446Q1301 399 1336 405 M1061 342H1110",
        ),
      );
    }
  }
  c.restore();
}

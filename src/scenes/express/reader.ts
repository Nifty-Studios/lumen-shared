import type { ReaderStory } from "./story";

type Brush = CanvasRenderingContext2D;
type Pose = ReturnType<ReaderStory["pose"]>;
const skirt = new Path2D(
  "M1096 942 Q1149 841 1182 738 Q1207 674 1262 698 L1368 713 1430 721 1511 726 Q1562 764 1551 840 L1465 866 1420 942Z",
);
const bodice = new Path2D("M1411 650 L1420 621 Q1384 579 1458 491 L1454 473 1511 455 1529 493 1532 580 1517 672 1414 653Z");
const forearm = new Path2D("M1369 650 L1448 681 1435 716 1362 681Z");
const hand = new Path2D(
  "M1379 650 Q1354 620 1310 626L1306 632 1331 641 1315 640 1313 646 1339 653 1321 651 1320 659 1343 665 1329 663 1331 671 1370 684Z",
);
const head = new Path2D(
  "M1384 383L1394 356 1460 331 1547 344 1562 383 1561 418 1538 436 1517 439 1514 469 1466 488 1454 453 Q1416 478 1411 450 L1406 443 1406 433 1393 426 1402 415 1392 390Z",
);
const hat = new Path2D(
  "M1332 381Q1327 366 1384 333L1388 310Q1432 280 1490 279L1527 297 1550 310 1578 346 1594 390 1579 399 1589 473 1569 468 1546 364 Q1490 323 1394 394Z",
);
const paper = new Path2D("M1189 555L1203 515 1225 532 1270 511 1305 591 1369 708 1291 696 1262 665 1248 655 1244 632 1253 620Z");
const nearSleeve = new Path2D(
  "M1476 530 Q1501 457 1544 521 Q1575 541 1540 643 L1531 697 Q1512 752 1462 725 Q1442 706 1469 676 L1477 640Z",
);

function cut(c: Brush, source: HTMLImageElement, path: Path2D) {
  c.save();
  c.clip(path);
  c.drawImage(source, 0, 0);
  c.restore();
}

function stroke(c: Brush, path: string, ink: string, width: number) {
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke(new Path2D(path));
}

// A wrist follows the edge of the paper, then traces a high arc to her
// temple. Solve for the elbow so the gloved forearm stays connected.
function arm(c: Brush, img: HTMLImageElement, x: number, y: number, lift: number, angle: number) {
  const sx = 1511,
    sy = 542;
  const dx = x - sx,
    dy = y - sy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const along = (len * len + 161 ** 2 - 135 ** 2) / (2 * len);
  const bend = Math.sqrt(Math.max(0, 161 ** 2 - along ** 2));
  const ex = sx + (dx * along + dy * bend) / len,
    ey = sy + (dy * along - dx * bend) / len;
  c.save();
  c.translate(sx, sy);
  c.rotate(Math.atan2(ey - sy, ex - sx) - 1.68);
  c.scale(1, Math.hypot(ex - sx, ey - sy) / 161);
  c.translate(-sx, -sy);
  cut(c, img, nearSleeve);
  c.restore();
  c.save();
  c.translate(ex, ey);
  c.rotate(Math.atan2(y - ey, x - ex) - Math.atan2(-40, -125));
  c.scale(Math.hypot(x - ex, y - ey) / 131, 1);
  c.translate(-1494, -704);
  // At the elbow the puffed fabric and the cuff overlap, even at full bend.
  c.save();
  c.clip(new Path2D("M1410 665 L1499 685 Q1517 711 1481 726 L1405 701Z"));
  // Continue the patterned sleeve over the bend instead of stretching the cuff.
  c.drawImage(img, 1471, 541, 73, 73, 1405, 660, 112, 78);
  c.restore();
  cut(c, img, forearm);
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(angle - 0.31);
  c.translate(-1369, -664);
  cut(c, img, hand);
  if (lift > 0.1) {
    stroke(c, "M1355 638 Q1346 630 1342 616", "#977866", 10);
    stroke(c, "M1355 638 Q1346 630 1342 616", "#e8d4bf", 7);
  }
  c.restore();
}

// Curl a sheet around its fold, projecting each narrow strip separately.
// The underside first catches the lamp, then falls into the spine's shadow.
function turn(c: Brush, phase: number) {
  const a = phase * Math.PI;
  c.save();
  c.translate(1225, 534);
  c.rotate(-0.45);
  const corner = (i: number, bottom: number) => {
    const u = i / 24,
      arc = Math.sin(a);
    return [
      u * 48 * Math.cos(a) + arc * Math.sin(u * Math.PI) * 12 + bottom * 6,
      bottom * 164 - arc * u * (bottom ? 18 : 36) - arc * Math.sin(u * Math.PI) * 14,
    ] as const;
  };
  for (let i = 0; i < 24; i++) {
    const path = new Path2D();
    path.moveTo(...corner(i, 0));
    path.lineTo(...corner(i + 1, 0));
    path.lineTo(...corner(i + 1, 1));
    path.lineTo(...corner(i, 1));
    path.closePath();
    const light = 60 + Math.sin((i / 24) * Math.PI + a) * 12;
    c.fillStyle = `hsl(32 31% ${light}%)`;
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 1;
    c.fill(path);
    c.stroke(path);
  }
  for (let y = 9; y < 148; y += 5) {
    c.beginPath();
    for (let i = 2; i <= 22; i++) c.lineTo(...corner(i, y / 164));
    c.lineWidth = y < 15 ? 3 : 1;
    c.strokeStyle = "#48352a99";
    c.stroke();
  }
  c.restore();
}

export function passenger(c: Brush, img: HTMLImageElement, t: number, pose: Pose) {
  const { lap, reach, hat: fix, mess, tilt, page, edition } = pose;
  const breath = 2 * Math.sin(t * 1.57);
  const flip = Math.sin(Math.PI * page);
  c.save();
  c.translate(0, breath * 0.6);
  const angle = -0.71 * lap - 0.05 * flip + 0.014 * Math.sin(t * 0.97);
  c.save();
  const farX = 1350 - 78 * Math.cos(angle) + 44 * Math.sin(angle);
  const farY = 693 - 78 * Math.sin(angle) - 44 * Math.cos(angle);
  // Her other hand keeps hold of the folded edge as the paper descends.
  c.translate(1450, 673);
  c.rotate(Math.atan2(farY - 673, farX - 1450) - Math.PI);
  c.scale(Math.hypot(1450 - farX, 673 - farY) / 153, 1);
  c.beginPath();
  c.roundRect(-158, -14, 170, 33, 14);
  c.clip();
  c.save();
  c.translate(-166, -14);
  c.scale(2.35, 1);
  c.rotate(-0.37);
  c.drawImage(img, -1370, -652);
  c.restore();
  for (let i = 1; i <= 10; i++) stroke(c, `M${-159 + i * 11} -15l-8 29`, "#ffedda60", 2);
  c.fillStyle = "#26171355";
  c.fillRect(-162, -19, 179, 50);
  c.restore();
  // The belt and pleats hidden by the resting arm have to be complete
  // underneath the sleeve, even when she reaches past her face.
  c.save();
  c.clip(new Path2D("M1363 718 L1415 611 1520 622 1513 744Z"));
  c.drawImage(img, 1220, 745, 163, 107, 1360, 620, 165, 127);
  c.restore();
  cut(c, img, skirt);
  cut(c, img, bodice);
  stroke(c, "M1415 659L1516 672", "#39241d", 17);
  c.strokeStyle = "#cf974c";
  c.lineWidth = 3;
  c.strokeRect(1433, 654, 15, 18);
  c.save();
  c.translate(1485, 476);
  c.rotate(0.09 * reach - 0.04 * flip + 0.013 * Math.sin(t * 0.87));
  c.translate(-1485, -476 + breath);
  cut(c, img, head);
  if (t % 5.7 > 0.19 && !reach) {
    stroke(c, "M1401 403q7 6 16 -1", "#4a251d", 3);
    c.fillStyle = "#e9b07a";
    c.fillRect(1404, 405, 2, 2);
  } else {
    stroke(c, "M1401 403q7 6 16 -1", "#b26440", 6);
    stroke(c, "M1400 404q9 6 17 -2", "#351b1b", 2);
  }
  if (mess > 0) {
    // Ringlets spring free from the pins at the temple and nape.
    for (let i = 0; i < 16; i++) {
      const back = i % 2 === 0;
      const x = back ? 1519 + i * 1.4 : 1419 + i * 1.65;
      const y = back ? 404 : 366;
      const wave = mess * (8 + Math.sin(i + t * 4) * 3);
      const d = new Path2D();
      d.moveTo(x, y);
      for (let k = 1; k <= 46; k++) {
        const u = k / 46;
        d.lineTo(
          x + (back ? 1 : -1) * mess * u * (back ? 21 + i * 1.7 : 10 + i * 0.72) + wave * Math.sin(u * 12 + i) * u,
          y + u * mess * (72 + 37 * Math.sin(i * 3.7)),
        );
      }
      c.lineCap = "round";
      c.strokeStyle = "#251311";
      c.lineWidth = 6 * mess;
      c.stroke(d);
      c.strokeStyle = i % 3 ? "#6e3825" : "#a4562f";
      c.lineWidth = 1.2 * mess;
      c.stroke(d);
    }
  }
  c.translate(1460, 352 - tilt * 9 - fix * 7);
  c.rotate(tilt * 0.15 + fix * 0.035 * Math.sin(t * 15));
  c.translate(-1460, -352);
  cut(c, img, hat);
  c.restore();

  c.save();
  c.translate(1350, 693);
  c.rotate(angle);
  c.translate(-1350, -693);
  cut(c, img, paper);
  // The print continues underneath the thumb.
  c.save();
  c.clip(paper);
  c.translate(1298, 624);
  c.rotate(-0.4);
  c.fillStyle = "#927a61";
  c.fillRect(0, 0, 40, 70);
  for (let i = 0; i < 17; i++) stroke(c, `M3 ${i * 4 + 2}h${34 - (i % 4)}`, "#574639", 1.8);
  c.restore();
  if (edition % 2) {
    c.save();
    c.translate(1244, 542);
    c.rotate(-0.44);
    c.fillStyle = "#ba9f80";
    c.fillRect(0, 0, 27, 46);
    c.fillStyle = "#5f5145";
    for (let i = 0; i < 10; i++) c.fillRect(2, 2 + i * 4, 20 + (i % 4), i ? 1 : 3);
    c.restore();
  }
  if (flip > 0.001) turn(c, page);
  c.restore();

  const gripX = 1350 + 19 * Math.cos(angle) + 29 * Math.sin(angle);
  const gripY = 693 + 19 * Math.sin(angle) - 29 * Math.cos(angle);
  const sweep = Math.sin(reach * Math.PI);
  const x = gripX + (1490 + 29 * Math.sin(t * 4) * (1 - fix) - gripX) * reach - 45 * sweep - 65 * flip - 51 * fix;
  const y = gripY + (443 - gripY) * reach - 67 * fix - 52 * flip;
  arm(c, img, x, y, reach, 0.31 + reach * 1.03 + angle * (1 - reach) + flip * 0.6);
  c.restore();
}

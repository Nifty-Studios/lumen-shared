import { newspaper, pinch } from "./newsprint";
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
function arm(c: Brush, img: HTMLImageElement, x: number, y: number, lift: number, angle: number, sx: number, sy: number) {
  const dx = x - sx,
    dy = y - sy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const upper = 161 - 42 * lift;
  const lower = 135 - 6 * lift;
  const along = (len * len + upper ** 2 - lower ** 2) / (2 * len);
  const bend = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const ex = sx + (dx * along + dy * bend) / len,
    ey = sy + (dy * along - dx * bend) / len;
  c.save();
  c.translate(sx, sy);
  c.rotate(Math.atan2(ey - sy, ex - sx) - 1.68);
  c.scale(1, Math.hypot(ex - sx, ey - sy) / 161);
  c.translate(-1511, -542);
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
  // The wrist turns with the bones of the forearm. Keep flexion within
  // a small arc even when the elbow comes forward to reach her temple.
  const fore = Math.atan2(y - ey, x - ex);
  const delta = angle - fore;
  const flex = Math.atan2(Math.sin(delta), Math.cos(delta));
  const rotation = fore + Math.max(-0.46, Math.min(0.46, flex));
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.fillStyle = "#d1b79e";
  c.beginPath();
  c.ellipse(0, 0, 15, 13, 0, 0, Math.PI * 2);
  c.fill();
  c.rotate(Math.PI - 0.31);
  c.translate(-1369, -664);
  cut(c, img, hand);
  c.restore();
}

export function passenger(c: Brush, img: HTMLImageElement, t: number, pose: Pose) {
  const { lap, reach, hat: fix, mess, tilt, edition, lips } = pose;
  const page = pose.page + pose.interrupted;
  const flip = Math.sin(Math.PI * page);
  c.save();

  const angle = -0.64 * lap - 0.095 * lips - 0.05 * flip + 0.014 * Math.sin(t * 0.97);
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
  // Pivot at the belt. Chest expansion lifts the shoulder and carries the
  // collar, face and hat together, with a smaller delayed nod at the neck.
  const cycle = t * 1.36 + 0.12 * Math.sin(0.67 * t);
  const inhale = 0.5 - 0.5 * Math.cos(cycle);
  const rise = 5.6 * inhale;
  const sway = 2 * Math.sin(0.79 * t) - 3 * inhale - 5 * lips;
  const sx = 1511 + sway,
    sy = 542 - rise * 0.7;
  c.save();
  c.translate(1482 + sway, 662);
  c.scale(1 + 0.023 * inhale, 1 + rise / 190);
  c.translate(-1482, -662);
  c.fillStyle = "#9a5938";
  c.fill(new Path2D("M1455 425L1506 419 1512 471 1463 490Z"));
  cut(c, img, bodice);
  // Keep the cap of the sleeve seated on the shoulder as the elbow swings.
  c.save();
  c.beginPath();
  c.ellipse(1508, 546, 40, 44, 0, 0, Math.PI * 2);
  c.clip();
  c.drawImage(img, 0, 0);
  c.restore();
  c.save();
  c.translate(1480, 452);
  const nod = 0.026 * reach - 0.034 * flip + 0.012 * Math.sin(cycle - 0.55) - 0.035 * lips;
  c.rotate(nod);
  c.translate(-1480, -452);
  // Keep an unbroken mass of hair under the hat when the brim tips up.
  c.fillStyle = "#301b17";
  c.fill(new Path2D("M1386 381Q1380 326 1467 316Q1556 312 1555 397L1515 421Z"));
  cut(c, img, head);
  if (t % 5.7 > 0.16 && reach < 0.85) {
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
      const x = back ? 1510 + i * 1.4 : 1431 + i * 1.65;
      const y = back ? 389 : 366;
      const wave = mess * (8 + Math.sin(i + t * 4) * 3);
      const d = new Path2D();
      d.moveTo(x, y);
      for (let k = 1; k <= 46; k++) {
        const u = k / 46;
        d.lineTo(
          x + (back ? 1 : -1) * mess * u * (back ? 21 + i * 1.7 : 10 + i * 0.72) + wave * Math.sin(u * 12 + i) * u,
          y + u * mess * (75 + 23 * Math.sin(i * 3.7)),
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
  c.translate(1460, 352 - tilt * 2 - fix * 2);
  c.rotate(tilt * 0.065 + fix * 0.018 * Math.sin(t * 9));
  c.translate(-1460, -352);
  cut(c, img, hat);
  c.restore();
  cut(c, img, new Path2D("M1454 475L1513 453 1521 483 1461 500Z"));
  c.restore();
  stroke(c, "M1415 659L1516 672", "#39241d", 17);
  c.strokeStyle = "#cf974c";
  c.lineWidth = 3;
  c.strokeRect(1433, 654, 15, 18);

  c.save();
  c.translate(1350, 693);
  c.rotate(angle);
  c.translate(-1350, -693);
  newspaper(c, page, edition, t);
  c.restore();

  const [px, py] = pinch(page, t);
  const gripX = 1350 + (px - 1350) * Math.cos(angle) - (py - 693) * Math.sin(angle);
  const gripY = 693 + (px - 1350) * Math.sin(angle) + (py - 693) * Math.cos(angle);
  const lift = reach + lips;
  const sweep = Math.sin(lift * Math.PI);
  // Sweep the loose curl back, then settle the front edge of the hat.
  const comb = 1 - mess;
  const templeX = 1417 + 40 * comb - 51 * fix;
  const templeY = 462 - 18 * comb - 47 * fix;
  const x = gripX * (1 - lift) + (templeX + sway) * reach + (1393 + sway) * lips - 50 * sweep;
  const y = gripY * (1 - lift) + (templeY - rise) * reach + (505 - rise) * lips;
  arm(c, img, x, y, lift, Math.PI + 0.38 + angle * (1 - lift) + 1.6 * reach + 1.26 * lips, sx, sy);
  c.restore();
}

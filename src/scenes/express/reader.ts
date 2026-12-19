import { expression } from "./expression";
import { newspaper, pinch } from "./newsprint";
import type { ReaderStory } from "./story";
type Pose = ReturnType<ReaderStory["pose"]>;

type Brush = CanvasRenderingContext2D;

const skirt = new Path2D(
  "M1096 942 Q1149 841 1182 738 Q1207 674 1262 698 L1368 713 1430 721 1511 726 Q1562 764 1551 840 L1465 866 1420 942Z",
);
const bodice = new Path2D(
  "M1411 650 L1420 621 Q1384 579 1458 491 L1454 473 1511 455 1529 493 1532 580 1517 672 1414 653Z",
);
const forearm = new Path2D("M1369 650 L1448 681 1435 716 1362 681Z");
const hand = new Path2D(
  "M1378 652 Q1360 625 1330 626 Q1306 622 1306 631 Q1307 635 1335 639 Q1309 636 1314 645 Q1315 649 1338 652 Q1316 648 1320 657 Q1321 661 1340 664 Q1324 661 1330 669 Q1332 673 1368 683Z",
);
// The whole profile, including the temple and eyebrow, belongs to the
// head. The inner edge of the brim overlaps only shadowed hair.
const head = new Path2D(
  "M1369 370 Q1379 351 1414 346 L1465 345 1547 356 Q1562 400 1544 423 Q1541 442 1502 443 L1514 469 1463 490 1452 453 Q1414 478 1413 453 L1406 450 1406 444 Q1399 444 1401 434 L1392 431 Q1390 429 1394 424 Q1402 411 1393 405 Q1384 403 1375 394 Q1366 388 1369 370Z",
);
const hat = new Path2D(
  "M1331 381 Q1324 362 1378 337 L1386 311 Q1425 284 1487 279 Q1512 277 1519 292 L1530 293 1546 307 1543 325 Q1589 330 1579 363 Q1609 383 1579 399 L1586 453 1580 450 1591 496 1577 488 1566 498 1565 449 1553 459 1558 399 1547 400 1544 366 Q1479 338 1393 351 Q1362 364 1369 392 Q1339 386 1331 381Z",
);
const nearSleeve = new Path2D(
  "M1477 530 Q1501 468 1543 520 Q1573 548 1534 635 L1526 696 Q1510 749 1465 724 Q1446 705 1475 673 L1480 640Z",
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
function arm(
  c: Brush,
  img: HTMLImageElement,
  x: number,
  y: number,
  lift: number,
  angle: number,
  sx: number,
  sy: number,
) {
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
  c.clip(new Path2D("M1430 680 Q1440 670 1464 680 Q1505 677 1512 701 Q1508 741 1465 724 Q1437 719 1427 702Z"));
  // Continue the patterned sleeve over the bend instead of stretching the cuff.
  c.drawImage(img, 1431, 671, 88, 62, 1425, 672, 90, 63);
  c.restore();
  cut(c, img, forearm);
  stroke(c, "M1431 679Q1427 695 1420 708", "#5e382b85", 1.3);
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
  c.save();
  c.beginPath();
  c.ellipse(0, 0, 11, 13, 0, 0, Math.PI * 2);
  c.clip();
  c.rotate(Math.PI - 0.36);
  c.drawImage(img, 1385, 660, 24, 26, -16, -15, 32, 30);
  c.restore();
  c.rotate(Math.PI - 0.31);
  c.translate(-1369, -664);
  cut(c, img, hand);
  c.restore();
}

export function passenger(c: Brush, img: HTMLImageElement, t: number, pose: Pose) {
  const { lap, reach, cover, hat: fix, mess, tilt, edition, lips } = pose;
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
  c.clip(
    new Path2D("M1370 723 Q1422 681 1426 610 L1517 601 Q1501 666 1525 714 Q1535 738 1518 747 Q1460 730 1370 723Z"),
  );
  c.drawImage(img, 1212, 737, 174, 128, 1370, 596, 169, 154);

  const pleats = c.createLinearGradient(1480, 678, 1535, 676);
  pleats.addColorStop(0, "#27121111");
  pleats.addColorStop(1, "#271211ae");
  c.fillStyle = pleats;
  c.fillRect(1360, 625, 180, 124);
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
  c.fillStyle = "#552d20";
  c.fill(new Path2D("M1455 425L1504 419 1510 471 1463 490Z"));
  cut(c, img, bodice);
  // Keep the cap of the sleeve seated on the shoulder as the elbow swings.
  c.save();
  c.beginPath();
  c.ellipse(1508, 546, 40, 44, 0, 0, Math.PI * 2);
  c.clip();
  c.drawImage(img, 0, 0);
  c.restore();
  c.save();
  // Keep the neck anchored as the face turns behind the glove.
  c.translate(1480 - 3 * pose.shake, 452);
  const nod = 0.026 * reach - 0.048 * cover - 0.034 * flip + 0.012 * Math.sin(cycle - 0.55) - 0.035 * lips;
  c.rotate(nod - 0.036 * pose.shake);
  c.translate(-1480, -452);
  // Keep an unbroken mass of hair under the hat when the brim tips up.
  c.fillStyle = "#301b17";
  c.fill(new Path2D("M1365 389Q1359 326 1467 316Q1556 312 1555 397L1515 421 1385 396Z"));
  cut(c, img, head);
  expression(c, pose);
  if (mess > 0) {
    // Ringlets spring free from the pins at the temple and nape.
    for (let i = 0; i < 16; i++) {
      const back = i % 2 === 0;
      const x = back ? 1510 + i * 1.4 : 1439 + i * 1.65;
      const y = back ? 389 + 3 * Math.sin(i) : 369 + 6 * Math.cos(i);
      const wave = mess * (8 + Math.sin(i + t * 4) * 3);
      const length = mess * (75 + 23 * Math.sin(i * 3.7));
      const lock = new Path2D();
      const glint = new Path2D();
      for (let k = 0; k <= 92; k++) {
        const u = 1 - Math.abs(k - 46) / 46;
        const turn = u * (11 + i * 0.3) + i;
        const centre = x + (back ? 1 : -1) * mess * u * (back ? 21 + i * 1.7 : 8 + i * 0.53) + wave * Math.sin(turn) * u;
        const width = mess * (2.7 + 1.2 * Math.cos(turn)) * (1 - u * u);
        lock.lineTo(centre + (k < 46 ? -width : width), y + u * length);
        if (k < 46) glint.lineTo(centre - width * 0.33, y + u * length);
      }
      const strand = c.createLinearGradient(x, y, x, y + length);
      strand.addColorStop(0, "#30181100");
      strand.addColorStop(0.17, i % 3 ? "#321912" : "#231311");
      c.fillStyle = strand;
      c.fill(lock);
      const sheen = c.createLinearGradient(x, y, x, y + length);
      sheen.addColorStop(0, "#74381900");
      sheen.addColorStop(0.45, i % 3 ? "#773e29" : "#9a5132");
      sheen.addColorStop(1, "#71382000");
      c.strokeStyle = sheen;
      c.lineWidth = mess * 1.3;
      c.stroke(glint);
    }
  }
  c.translate(1393, 352 - fix * 1.5);
  c.rotate(tilt * 0.065 + fix * 0.018 * Math.sin(t * 9));
  c.translate(-1393, -352);
  cut(c, img, hat);
  c.restore();
  cut(c, img, new Path2D("M1454 475L1513 453 1521 483 1461 500Z"));
  c.restore();
  c.save();
  c.clip(new Path2D("M1411 650 Q1454 661 1505 661 L1509 682 Q1460 680 1407 668Z"));
  c.drawImage(img, 1451, 657, 19, 15, 1407, 649, 105, 35);
  c.fillStyle = "#30171577";
  c.fillRect(1406, 649, 106, 36);
  c.restore();
  cut(c, img, new Path2D("M1431 652L1450 655 1446 677 1428 674Z"));

  c.save();
  c.translate(1350, 693);
  c.rotate(angle);
  c.translate(-1350, -693);
  newspaper(c, page, edition, t, img);
  c.restore();

  const [px, py] = pinch(page, t);
  const gripX = 1350 + (px - 1350) * Math.cos(angle) - (py - 693) * Math.sin(angle);
  const gripY = 693 + (px - 1350) * Math.sin(angle) + (py - 693) * Math.cos(angle);
  const lift = reach + lips;
  const sweep = Math.sin(lift * Math.PI);
  // Sweep the loose curl back, then settle the front edge of the hat.
  const comb = 1 - mess;
  const templeX = (1414 - 2.5 * pose.shake) * cover + (1425 + 39 * comb - 9 * fix) * (1 - cover);
  const templeY = (456 + 2 * pose.shake) * cover + (465 - 19 * comb - 43 * fix) * (1 - cover);
  const x = gripX * (1 - lift) + (templeX + sway) * reach + (1393 + sway) * lips - (50 - 45 * reach) * sweep;
  const y = gripY * (1 - lift) + (templeY - rise) * reach + (505 - rise) * lips + 35 * reach * sweep;
  arm(c, img, x, y, lift, Math.PI + 0.38 + angle * (1 - lift) + (1.6 - 0.61 * cover) * reach + 1.26 * lips, sx, sy);
  c.restore();
}

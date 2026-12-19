import type { SceneLook } from "../kit";
import { city } from "./city";
import { steam } from "./traffic";
import { passenger } from "./reader";
import { ReaderStory } from "./story";

export type ExpressMotion = "full" | "calm" | "still";
export interface ExpressOptions {
  look: SceneLook;
  motion: ExpressMotion;
  paused: () => boolean;
  /** Unlike typing, a suspended phone stage needs no animation loop. */
  suspended?: boolean;
  cadence: () => number;
}

// The sidebar has its own fixed width. The portion right of its partition
// occupies x=410..1672 of both aligned 1672 x 941 illustrations.
export const frame = { left: 410, width: 1262, height: 941 };
export const hair = { left: 1390, top: 311, width: 194, height: 148 };

export function board(canvas: HTMLCanvasElement, empty: string, reader: string, options: ExpressOptions) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const cabin = new Image(),
    woman = new Image();
  const story = new ReaderStory();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let ready = false,
    gone = false,
    timer = 0,
    last = 0,
    due = 0,
    t = 0.25;
  canvas.width = frame.width;
  canvas.height = frame.height;
  c.translate(-frame.left, 0);

  function draw() {
    const look = options.look;
    c.drawImage(cabin, 0, 0, 1672, 941);
    city(c, look, t, woman);
    steam(c, 628, 716, t, 10, 16);
    passenger(c, woman, t, story.pose(t));
    const night = 1 - look.daylight;
    if (document.documentElement.dataset.lights === "off") {
      c.fillStyle = "rgba(10,15,32,.29)";
      c.fillRect(410, 0, 1262, 941);
      c.fillStyle = "#151522cf";
      c.fill(new Path2D("M1443 149L1507 145L1503 207L1490 227L1461 228L1448 211Z"));
    }
    const lit = document.documentElement.dataset.lights !== "off";
    const grad = c.createRadialGradient(1470, 186, 70, 1470, 186, 920);
    grad.addColorStop(0, `rgba(255,172,82,${lit ? 0.07 + 0.1 * night + 0.02 * Math.sin(5 * t) : 0})`);
    grad.addColorStop(0.55, `rgba(30,19,35,${0.17 * night})`);
    grad.addColorStop(1, `rgba(7,9,25,${0.35 * night})`);
    c.fillStyle = grad;
    c.fillRect(410, 0, 1262, 941);
  }

  function moving() {
    return options.motion === "full" && !reduced.matches && !document.hidden && !options.suspended;
  }

  function tick(now: number) {
    if (gone || !moving()) return;
    if (options.paused()) {
      last = now;
      due = 0;
    } else if (!last || now + 0.5 >= due) {
      // Accumulate deadlines instead of rounding every interval up to a refresh.
      // Skip missed frames after a stall and never queue catch-up draws.
      const period = options.cadence();
      due = (due && now - due < period ? due : now) + period;
      if (last) t += Math.min(0.15, (now - last) / 1000);
      last = now;
      if (t - story.touched >= (story.taps === 3 ? 5.6 : 2.2)) story.taps = 0;
      draw();
    }
    timer = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(timer);
    if (!ready || gone || document.hidden || options.suspended) return;
    last = due = 0;
    if (options.motion !== "full" || reduced.matches) {
      story.taps = 0;
      story.touched = -10;
      story.turnAt = t + 5;
    }
    draw();
    if (moving()) timer = requestAnimationFrame(tick);
  }
  const lightSwitch = new MutationObserver(sync);
  lightSwitch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lights"] });
  cabin.src = empty;
  woman.src = reader;
  Promise.all([cabin.decode(), woman.decode()]).then(
    () => {
      if (gone) return;
      ready = true;
      sync();
    },
    () => {
      if (!gone && woman.naturalWidth) c.drawImage(woman, 0, 0);
      else if (!gone && cabin.naturalWidth) c.drawImage(cabin, 0, 0);
    },
  );
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  return {
    touch() {
      if (ready && moving() && !options.paused()) story.touch(t);
    },
    update(next: ExpressOptions) {
      options = next;
      sync();
    },
    leave() {
      gone = true;
      lightSwitch.disconnect();
      cancelAnimationFrame(timer);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    },
  };
}

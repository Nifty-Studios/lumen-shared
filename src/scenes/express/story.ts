import { gesture } from "./poses";

// Sample the two sides of the Blender curve independently so holds stay exact.
export function channel(name: keyof typeof gesture, time: number) {
  const [[a, b, c, d], samples] = gesture[name];
  if (time <= a || time >= d) return 0;
  if (time >= b && time <= c) return 1;
  const u = time < b ? 16 * (time - a) / (b - a) : 17 + 16 * (time - c) / (d - c);
  const i = Math.min(32, Math.floor(u));
  return samples[i]! + (u - i) * (samples[i+1]! - samples[i]!);
}

// Seconds of visible, unpaused scene time. A tap can interrupt a page turn;
// once the full routine starts, let her finish before accepting another tap.
export class ReaderStory {
  taps = 0;
  touched = -10;
  turnAt = 5;
  edition = 0;
  private lipsAt = 11;
  private lastTap = -10;
  private blinkAt = 3.4;
  private previous = { blink: 0, reach: 0, mess: 0, lips: 0, page: 0 };

  touch(t: number) {
    if (this.taps === 3 && t - this.touched < 5.6) return;
    const old = this.pose(t);
    this.previous = { ...old, page: old.page + old.interrupted };
    this.taps = t - this.lastTap < 1.15 ? this.taps + 1 : 1;
    this.lastTap = t;
    this.lipsAt = t + 14;
    this.touched = t;
    this.turnAt = t + (this.taps === 3 ? 10 : 6);
  }

  pose(t: number) {
    const dt = t - this.touched;
    const big = this.taps === 3;
    const up = (from: number, to: number) => ease((dt - from) / (to - from));
    const hold = (a: number, b: number, c: number, d: number) => up(a, b) - up(c, d);
    const lap = big ? channel("lap", dt) : 0;
    const blend = up(0, 0.36);
    const reachTarget = big ? channel("reach", dt) : hold(0.42, 1.03, 1.42, 2.14);
    const reach = reachTarget + (1 - blend) * this.previous.reach;
    const hat = big ? channel("hat", dt) : 0;
    const mess = big
      ? channel("mess", dt) + this.previous.mess * (1 - up(0, 0.24))
      : (this.previous.mess + (this.taps / 3 - this.previous.mess) * up(0, 0.24)) * (1 - up(1, 1.56));
    const glance = big ? channel("glance", dt) : 0;
    // She notices the loose curl first. Her smile follows the
    // glance and softens again while her fingers come up to her temple.
    const smile = big ? channel("smile", dt) : 0;
    // Close for the sweep past her eye, then look back down while
    // finishing the adjustment. The wrist may stay raised much longer.
    const flinch = big ? channel("blink", dt) : hold(0.78, 0.9, 0.98, 1.18);
    if (t >= this.blinkAt + 0.36) this.blinkAt = t + 4.6 + 1.35 * Math.sin(t * 1.7);
    const age = t - this.blinkAt;
    const idle = ease(age / 0.11) - ease((age - 0.17) / 0.19);
    const blink = Math.max(flinch, this.previous.blink * (1 - up(0, 0.19)), idle * (1 - hold(0, 0.17, 1.8, 2.1)));
    const tilt = big ? channel("tilt", dt) : 0;
    if (t >= this.turnAt + 2.65) {
      this.turnAt = t + 11 + ((this.edition * 7) % 6);
      this.edition++;
    }
    // The free hand pauses near her mouth between articles. Leave enough
    // room to get it back to the page before another turn.
    if (t >= this.lipsAt + 3.6) this.lipsAt = Infinity;
    if (t >= this.turnAt && t < this.turnAt + 2.65 && this.edition % 2 === 0) this.lipsAt = this.turnAt + 6;
    const resting = t - this.lipsAt;
    const lips = ease(resting / 0.98) - ease((resting - 2.15) / 1.22) + (1 - blend) * this.previous.lips;
    const page = ease((t - this.turnAt) / 2.65);
    const interrupted = this.previous.page * (1 - blend);
    const face = (key: keyof typeof gesture) => big ? channel(key, dt) : 0;
    return { upperLip: face("upperLip"), lowerLip: face("lowerLip"), cheek: face("cheek"), squint: face("squint"), dimple: face("dimple"),
      lap, reach, hat, mess, tilt, glance, smile, blink, page, lips, interrupted, edition: this.edition };
  }
}

export function ease(n: number) {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
}

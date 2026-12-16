// Seconds of visible, unpaused scene time. A tap can interrupt a page turn;
// once the full routine starts, let her finish before accepting another tap.
export class ReaderStory {
  taps = 0;
  touched = -10;
  turnAt = 5;
  edition = 0;
  private lipsAt = 11;
  private lastTap = -10;
  private previous = { reach: 0, mess: 0, lips: 0, page: 0 };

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
    const lap = big ? hold(0.18, 1.05, 4.45, 5.55) : 0;
    const blend = up(0, 0.36);
    const reachTarget = big ? hold(0.85, 1.58, 3.95, 4.7) : hold(0.42, 1.03, 1.42, 2.14);
    const reach = reachTarget + (1 - blend) * this.previous.reach;
    const hat = big ? hold(2.72, 3.31, 3.95, 4.52) : 0;
    const mess = (this.previous.mess + (this.taps / 3 - this.previous.mess) * up(0, 0.24)) * (1 - (big ? up(1.6, 2.95) : up(1, 1.56)));
    const annoyed = big ? hold(0.22, 0.49, 1.1, 1.47) : 0;
    const tilt = big ? hold(0, 0.42, 3.35, 3.86) : 0;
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
    return { lap, reach, hat, mess, tilt, annoyed, page, lips, interrupted, edition: this.edition };
  }
}

export function ease(n: number) {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
}

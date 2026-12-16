// Seconds of visible, unpaused scene time. A tap can interrupt a page turn;
// once the full routine starts, let her finish before accepting another tap.
export class ReaderStory {
  taps = 0;
  touched = -10;
  turnAt = 5;
  edition = 0;

  touch(t: number) {
    if (this.taps === 3 && t - this.touched < 5.6) return;
    this.taps = t - this.touched < 1.15 ? this.taps + 1 : 1;
    this.touched = t;
    this.turnAt = t + (this.taps === 3 ? 10 : 6);
  }

  pose(t: number) {
    const dt = t - this.touched;
    const big = this.taps === 3;
    const up = (from: number, to: number) => ease((dt - from) / (to - from));
    const hold = (a: number, b: number, c: number, d: number) => up(a, b) - up(c, d);
    const lap = big ? hold(0.18, 1.05, 4.45, 5.55) : 0;
    const reach = big ? hold(0.85, 1.58, 3.95, 4.7) : hold(0.42, 1.03, 1.42, 2.14);
    const hat = big ? hold(2.72, 3.31, 3.95, 4.52) : 0;
    const mess = (this.taps / 3) * (1 - (big ? up(1.6, 2.95) : up(1, 1.56)));
    const tilt = big ? hold(0, 0.42, 3.35, 3.86) : 0;
    if (t >= this.turnAt + 2.65) {
      this.turnAt = t + 11 + ((this.edition * 7) % 6);
      this.edition++;
    }
    const page = ease((t - this.turnAt) / 2.65);
    return { lap, reach, hat, mess, tilt, page, edition: this.edition };
  }
}

export function ease(n: number) {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
}

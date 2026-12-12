import { describe, expect, it } from "vitest";
import { nextShuffle, shuffleAt, shuffleLength, shufflePairs, type ShuffleChoice, type ShuffleState } from "./shuffle";

const choice: ShuffleChoice = { scenes: ["forest", "medieval", "sky"], weathers: ["clear", "rain", "snow"], minutes: [10, 15] };

describe("shuffle", () => {
  it("pairs every theme with every weather", () => {
    expect(shufflePairs(choice)).toHaveLength(9);
    expect(shufflePairs({ ...choice, scenes: [], weathers: [] })).toEqual(["sky|live"]);
  });

  it("shows every pairing once before any comes round again, never the same twice in a row", () => {
    let state: ShuffleState | null = null;
    const seen: string[] = [];
    for (let i = 0; i < 27; i++) {
      state = nextShuffle(choice, state, i * 1000);
      seen.push(`${state.pick.scene ?? "sky"}|${state.pick.weather}`);
    }
    for (let round = 0; round < 3; round++) expect(new Set(seen.slice(round * 9, round * 9 + 9)).size).toBe(9);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });

  it("stays between the chosen minutes", () => {
    for (const r of [0, 0.5, 0.999]) {
      const ms = shuffleLength([10, 15], () => r);
      expect(ms).toBeGreaterThanOrEqual(10 * 60_000);
      expect(ms).toBeLessThanOrEqual(15 * 60_000);
    }
  });

  it("keeps a pairing while it lasts, and starts again when the choice changes", () => {
    const first = nextShuffle(choice, null, 0);
    expect(shuffleAt(choice, first, first.pick.until - 1)).toBe(first);
    expect(shuffleAt(choice, first, first.pick.until)).not.toBe(first);
    const only: ShuffleChoice = { ...choice, scenes: ["cyberpunk"], weathers: ["storm"] };
    const changed = shuffleAt(only, first, 1);
    expect(changed.pick).toMatchObject({ scene: "cyberpunk", weather: "storm" });
  });
});

describe("computeSky with values it doesn't know", () => {
  it("treats them as live instead of throwing", async () => {
    const { computeSky } = await import("./sky");
    const sky = computeSky({ now: Date.UTC(2026, 5, 1, 12), envTime: "afternoon" as never, envWeather: "hail" as never });
    expect(sky.live).toBe(true);
  });
});

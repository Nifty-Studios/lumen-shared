import { describe, expect, it } from "vitest";
import { createLumen } from "./index";
import { nodeDriver } from "./test-driver";

const settle = () => new Promise((r) => setTimeout(r, 30));

describe("shuffle on a device", () => {
  it("is off until chosen, then shows a pairing from the mix and moves on when asked", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    await settle();
    expect(lumen.shuffle.current()).toBeNull();

    const picks: unknown[] = [];
    lumen.shuffle.onChange((p) => picks.push(p));
    await lumen.updateSettings({ shuffle: true, shuffleScenes: ["forest", "cyberpunk"], shuffleWeathers: ["rain", "snow"] });
    await settle();
    const first = lumen.shuffle.current();
    expect(first && ["forest", "cyberpunk"].includes(first.scene!)).toBe(true);
    expect(first && ["rain", "snow"].includes(first.weather)).toBe(true);
    expect(first!.until - Date.now()).toBeGreaterThan(9 * 60_000);
    // The theme chosen before stays chosen underneath.
    expect(lumen.getSettings().scene).toBeNull();

    await lumen.shuffle.skip();
    const second = lumen.shuffle.current()!;
    expect(`${second.scene}|${second.weather}`).not.toBe(`${first!.scene}|${first!.weather}`);

    await lumen.updateSettings({ shuffle: false });
    await settle();
    expect(lumen.shuffle.current()).toBeNull();
    expect(picks.at(-1)).toBeNull();
  });
});

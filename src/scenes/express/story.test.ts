import { describe, expect, it } from "vitest";
import { ReaderStory } from "./story";

describe("Steam Express", () => {
  it("turns a leaf slowly, then reads a fresh column", () => {
    const story = new ReaderStory();
    expect(story.pose(4).page).toBe(0);
    expect(story.pose(6.325).page).toBeCloseTo(0.5);
    expect(story.pose(8)).toMatchObject({ edition: 1, page: 0 });
  });
  it("a single tap interrupts a turn but keeps the paper in hand", () => {
    const story = new ReaderStory();
    story.touch(6);
    expect(story.pose(6.1)).toMatchObject({ lap: 0, page: 0 });
    expect(story.pose(7.1).reach).toBe(1);
    expect(story.pose(8.3)).toMatchObject({ reach: 0, mess: 0, tilt: 0 });
    story.touch(9);
    expect(story.taps).toBe(1);
  });
  it("three quick taps lower the paper, fix the hair and hat and return to reading", () => {
    const story = new ReaderStory();
    for (const t of [0, 0.4, 0.7, 0.8, 1.3]) story.touch(t);
    expect(story.touched).toBe(0.7);
    expect(story.pose(2)).toMatchObject({ lap: 1, tilt: 1, mess: 1 });
    expect(story.pose(4.1)).toMatchObject({ reach: 1, hat: 1, lap: 1, mess: 0 });
    expect(story.pose(6.5)).toMatchObject({ reach: 0, lap: 0, hat: 0, tilt: 0, mess: 0 });
    expect(story.pose(12).page).toBeGreaterThan(0);
  });
});

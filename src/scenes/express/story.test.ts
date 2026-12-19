import { leaf, pinch } from "./newsprint";
import { describe, expect, it } from "vitest";
import { channel, ReaderStory } from "./story";

describe("Steam Express", () => {
  it("samples the face and wrist continuously at every display rate", () => {
    for (const name of ["smile", "upperLip", "lowerLip", "cheek", "squint", "dimple", "blink", "glance", "reach", "lap", "hat", "mess", "tilt"] as const) {
      let prior = 0;
      let maxStep = 0;
      for (let f = 0; f <= 720; f++) {
        const value = channel(name, f / 120);
        maxStep = Math.max(maxStep, Math.abs(value - prior));
        prior = value;
      }
      expect(maxStep).toBeGreaterThan(0);
      expect(maxStep).toBeLessThan(0.09);
      expect(prior).toBe(0);
    }
  });

  it("lifts the corner before parting the lips and relaxes the cheek last", () => {
    expect(channel("smile", 0.44)).toBeGreaterThan(0);
    expect(channel("lowerLip", 0.44)).toBe(0);
    expect(channel("cheek", 0.44)).toBe(0);
    expect(channel("lowerLip", 1.8)).toBe(0);
    expect(channel("cheek", 1.8)).toBeGreaterThan(0);
  });

  it("keeps the leading edge continuous through the fold", () => {
    for (const v of [0, 0.25, 0.72, 1]) {
      let prev = leaf(1, v, 0, 0);
      let maxStep = 0;
      for (let i = 1; i <= 160; i++) {
        const point = leaf(1, v, i / 160, 0);
        maxStep = Math.max(maxStep, Math.hypot(point[0] - prev[0], point[1] - prev[1]));
        prev = point;
      }
      expect(maxStep).toBeLessThan(3);
    }
    expect(leaf(1, 0, 0.5, 0)[1]).toBeLessThan(490);
  });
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

  it("gives a brief sideways glance only after repeated teasing", () => {
    const story = new ReaderStory();
    story.touch(0);
    expect(story.pose(0.5).glance).toBe(0);
    story.touch(0.6);
    expect(story.pose(1.1).glance).toBe(0);
    story.touch(1.2);
    expect(story.pose(1.2).glance).toBe(0);
    expect(story.pose(1.8)).toMatchObject({ glance: 1, mess: 1, reach: 0 });
    expect(story.pose(2.8)).toMatchObject({ glance: 0, mess: 1, reach: 1 });
  });

  it("closes quickly, holds, then opens more gradually", () => {
    const story = new ReaderStory();
    expect(story.pose(3.4).blink).toBe(0);
    expect(story.pose(3.455).blink).toBeCloseTo(0.5);
    expect(story.pose(3.54).blink).toBe(1);
    expect(story.pose(3.665).blink).toBeCloseTo(0.5);
    expect(story.pose(3.77).blink).toBe(0);
  });

  it("keeps the lid in place when a hair tap interrupts a blink", () => {
    const story = new ReaderStory();
    story.touch(0);
    const blink = story.pose(0.94).blink;
    story.touch(0.94);
    expect(story.pose(0.94).blink).toBe(blink);
    expect(story.pose(1.15).blink).toBe(0);
  });

  it("lets the glance lead the smile and reopens her eye before the hat adjustment", () => {
    const story = new ReaderStory();
    story.touch(0);
    expect(story.pose(0.94)).toMatchObject({ blink: 1, smile: 0 });
    expect(story.pose(1.2)).toMatchObject({ blink: 0, reach: 1 });
    for (const t of [2.8, 3, 3.2]) story.touch(t);
    expect(story.pose(3.55).glance).toBeGreaterThan(0);
    expect(story.pose(3.55).smile).toBe(0);
    expect(story.pose(4.1)).toMatchObject({ glance: 1, smile: 1, blink: 0 });
    expect(story.pose(4.5)).toMatchObject({ blink: 1, smile: 1 });
    expect(story.pose(5.2)).toMatchObject({ blink: 0, smile: 0, reach: 1 });
    expect(story.pose(6.7)).toMatchObject({ blink: 0, smile: 0, hat: 1 });
  });

  it("keeps her free hand clear of the pages while she touches her lips", () => {
    const story = new ReaderStory();
    let touches = 0,
      resting = false;
    for (let i = 0; i < 3000; i++) {
      const pose = story.pose(i / 25);
      if (pose.lips > 0) {
        expect(pose.page).toBe(0);
        if (!resting) touches++;
      }
      resting = pose.lips > 0;
    }
    expect(touches).toBeGreaterThan(1);
    expect(touches).toBeLessThan(story.edition);
  });

  it("eases out of an interrupted gesture instead of snapping to the paper", () => {
    const story = new ReaderStory();
    const pose = story.pose(12);
    story.touch(12);
    expect(story.pose(12).lips).toBe(pose.lips);
    expect(story.pose(12.5).lips).toBe(0);
    story.touch(13);
    const reach = story.pose(14).reach;
    story.touch(14);
    expect(story.pose(14).reach).toBe(reach);
  });

  it("keeps both ends of the crease pinned and returns the grip to the same edge", () => {
    for (let step = 0; step <= 100; step++) {
      const phase = step / 100;
      expect(leaf(0, 0, phase, 7)).toEqual([1222, 534]);
      expect(leaf(0, 1, phase, 7)).toEqual([1321, 707]);
      expect(pinch(phase, 7).every(Number.isFinite)).toBe(true);
    }
    expect(pinch(1, 7)[0]).toBeCloseTo(pinch(0, 7)[0]);
    expect(pinch(1, 7)[1]).toBeCloseTo(pinch(0, 7)[1]);
  });
});

import { describe, expect, it } from "vitest";
import { modeOn, modesSchema } from "./account";

describe("modes", () => {
  it("reads answers from before 2.3 with the old defaults", () => {
    const old = { tasks: true, notes: false, writing: true };
    expect(modeOn(old, "documents")).toBe(true);
    expect(modeOn({ tasks: true, notes: false, writing: false }, "documents")).toBe(false);
    expect(modeOn(old, "reading")).toBe(true);
    expect(modeOn(old, "notes")).toBe(false);
  });

  it("keeps Documents and Reading when they are given", () => {
    const m = modesSchema.parse({ tasks: false, notes: true, writing: false, documents: false, reading: true });
    expect(modeOn(m, "documents")).toBe(false);
    expect(modeOn(m, "reading")).toBe(true);
  });

  it("still takes the three old answers alone", () => {
    expect(modesSchema.safeParse({ tasks: true, notes: true, writing: false }).success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { sameData } from "./same";

describe("sameData", () => {
  it("compares records, arrays and maps by value", () => {
    expect(sameData({ a: [1, { b: "x" }], c: null }, { a: [1, { b: "x" }], c: null })).toBe(true);
    expect(sameData({ a: [1, 2] }, { a: [1, 3] })).toBe(false);
    expect(sameData({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameData(new Map([["k", { v: 1 }]]), new Map([["k", { v: 1 }]]))).toBe(true);
    expect(sameData(new Map([["k", 1]]), new Map([["j", 1]]))).toBe(false);
    expect(sameData(undefined, {})).toBe(false);
    expect(sameData([1], { 0: 1 })).toBe(false);
  });
  it("never treats class instances as equal by shape", () => {
    expect(sameData(new Date(1), new Date(1))).toBe(false);
  });
});

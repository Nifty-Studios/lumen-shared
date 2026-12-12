import { describe, expect, it } from "vitest";
import { createLumen } from "./index";
import { nodeDriver } from "./test-driver";

const spot = (pageId: string, page = 0) => ({ pageId, title: pageId, kind: "pdf", look: "lumen" as const, progress: page / 10, page, pages: 10 });

describe("reading", () => {
  it("remembers where each document was left, newest first, and forgets on request", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    const seen: number[] = [];
    lumen.reading.onChange((list) => seen.push(list.length));

    await lumen.reading.remember({ ...spot("a", 2), at: 1 });
    await lumen.reading.remember({ ...spot("b", 5), at: 2 });
    await lumen.reading.remember({ ...spot("a", 7), at: 3 });
    expect((await lumen.reading.list()).map((s) => s.pageId)).toEqual(["a", "b"]);
    expect((await lumen.reading.get("a"))?.page).toBe(7);

    await lumen.reading.forget("a");
    expect((await lumen.reading.list()).map((s) => s.pageId)).toEqual(["b"]);
    expect(await lumen.reading.get("a")).toBeUndefined();
    expect(seen.length).toBeGreaterThanOrEqual(4);

    await lumen.reading.clear();
    expect(await lumen.reading.list()).toEqual([]);
  });

  it("keeps only the most recent forty", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    for (let i = 0; i < 45; i++) await lumen.reading.remember({ ...spot(`p${i}`), at: i });
    const list = await lumen.reading.list();
    expect(list).toHaveLength(40);
    expect(list[0]?.pageId).toBe("p44");
  });
});

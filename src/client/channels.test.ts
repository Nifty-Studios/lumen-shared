import { describe, expect, it } from "vitest";
import type { Channel, ChannelMember } from "../account";
import { createLumen, channelFor, followedLook, sharesTheme } from "./index";
import { nodeDriver } from "./test-driver";

const person = (id: string, over: Partial<ChannelMember> = {}): ChannelMember => ({
  user: { id, email: `${id}@lumen.test`, name: id },
  status: "joined",
  follow: true,
  suggested: false,
  progress: 0,
  position: null,
  finished_at: null,
  read_at: null,
  ...over,
});
const look = { scene: "medieval", weather: "snow", time: "live" };
const channel = (over: Partial<Channel> = {}): Channel => ({
  id: "c1",
  page_id: "book",
  space_id: "s",
  title: "River",
  owner_id: "ada",
  theme_from: "ada",
  look,
  created_at: 1,
  closed_at: null,
  members: [person("ada"), person("ben")],
  ...over,
});

describe("reading channels", () => {
  it("shows the shared theme only to members who joined and follow it", () => {
    expect(followedLook(channel(), "ben")).toEqual(look);
    expect(followedLook(channel(), "ada")).toBeUndefined(); // her own
    expect(followedLook(channel({ members: [person("ada"), person("ben", { follow: false })] }), "ben")).toBeUndefined();
    expect(followedLook(channel({ members: [person("ada"), person("ben", { status: "invited" })] }), "ben")).toBeUndefined();
    expect(followedLook(channel({ closed_at: 5 }), "ben")).toBeUndefined();
    expect(followedLook(channel({ look: null }), "ben")).toBeUndefined();
    expect(sharesTheme(channel(), "ada")).toBe(true);
    expect(sharesTheme(channel({ theme_from: "ben" }), "ada")).toBe(false);
  });

  it("finds the open channel for a book, a joined one before an invite", () => {
    const invited = channel({ id: "c2", members: [person("cy"), person("ben", { status: "invited" })], owner_id: "cy" });
    const closed = channel({ id: "c0", closed_at: 3 });
    expect(channelFor([invited, closed, channel()], "book", "ben")?.id).toBe("c1");
    expect(channelFor([invited], "book", "ben")?.id).toBe("c2");
    expect(channelFor([channel()], "other", "ben")).toBeUndefined();
    expect(channelFor([channel()], "book", undefined)).toBeUndefined();
  });
});

describe("emptying the trash", () => {
  it("deletes trashed pages for good, with everything under them, and leaves the rest", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    const space = (await lumen.getSpace())!;
    const keep = await lumen.createPage(space, null);
    const gone = await lumen.createPage(space, null);
    const child = await lumen.createPage(await lumen.getSpace().then((s) => s!), gone);
    await lumen.renamePage(gone, "Secret plans");
    await lumen.writeMarkdown(gone, "launch codes");
    expect((await lumen.search("launch")).length).toBe(1);
    const alsoTrashed = await lumen.createPage((await lumen.getSpace())!, null);
    await lumen.setPageAlive(gone, false);
    await lumen.setPageAlive(alsoTrashed, false);
    expect((await lumen.trashedPages()).map((p) => p.id).sort()).toEqual([gone, alsoTrashed].sort());

    await lumen.deleteForever([gone]);
    expect((await lumen.trashedPages()).map((p) => p.id)).toEqual([alsoTrashed]);
    const purged = await lumen.getBlock(gone);
    expect(purged?.format).toEqual({ purged: true });
    expect(purged?.properties).toEqual({});
    expect((await lumen.getBlock(child))?.alive).toBe(false);
    expect(await lumen.search("launch")).toEqual([]);

    await lumen.emptyTrash();
    expect(await lumen.trashedPages()).toEqual([]);
    expect((await lumen.getBlock(keep))?.alive).toBe(true);
  });
});

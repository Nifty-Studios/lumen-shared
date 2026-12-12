import { describe, expect, it } from "vitest";
import { createLumen, type Lumen } from "../client";
import { nodeDriver } from "../client/test-driver";
import { ops } from "../schema/client";
import type { Op } from "../ops";
import { countWords, diffWords, goalProgress, PROJECT_TEMPLATES, streak, TEMPLATE_GROUPS, templateFor, templateOutline, textStats, writingDays, type TemplateNode } from "./index";
import { ICON_NODES } from "../icons";

describe("counting", () => {
  it("counts words the way a word processor does", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  Hello,   world! ")).toBe(2);
    expect(countWords("Don't stop — e-mail me at 3.5pm")).toBe(6);
    expect(countWords("— – ... !!")).toBe(0);
    expect(countWords("东京 is big")).toBe(4);
    expect(textStats("word ".repeat(460))).toEqual({ words: 460, characters: 1840, readingMinutes: 2 });
  });
});

describe("goals", () => {
  const days = (o: Record<string, number>) => new Map(Object.entries(o));

  it("counts a streak ending today or yesterday", () => {
    expect(streak(days({ "2026-12-01": 5, "2026-12-02": 3 }), "2026-12-02")).toBe(2);
    expect(streak(days({ "2026-11-30": 5, "2026-12-01": 3 }), "2026-12-02")).toBe(2);
    expect(streak(days({ "2026-11-30": 5 }), "2026-12-02")).toBe(0);
  });

  it("leaves rest days out of the writing days", () => {
    // Wed 2 Dec to Tue 8 Dec 2026, weekends off.
    expect(writingDays("2026-12-02", "2026-12-08", [0, 6])).toBe(5);
  });

  it("spreads what's left over the days before the deadline", () => {
    const target = { words: 10_000, deadline: "2026-12-11", session: 0, restDays: [] };
    // 10 days left including today; 4,000 written before today, 500 today.
    const p = goalProgress(4_500, target, days({ "2026-12-02": 500 }), "2026-12-02");
    expect(p).toMatchObject({ total: 4_500, todayTarget: 600, today: 500, daysLeft: 10, streak: 1 });
    expect(p.done).toBeCloseTo(0.45);
    expect(goalProgress(4_500, { ...target, session: 800 }, days({}), "2026-12-02").todayTarget).toBe(800);
  });
});

describe("diff", () => {
  it("marks the words that changed", () => {
    const d = diffWords("The cat sat on the mat.", "The black cat sat on a mat.");
    expect(d).toEqual([
      { kind: "same", text: "The " },
      { kind: "added", text: "black " },
      { kind: "same", text: "cat sat on " },
      { kind: "removed", text: "the " },
      { kind: "added", text: "a " },
      { kind: "same", text: "mat." },
    ]);
    expect(diffWords("same", "same")).toEqual([{ kind: "same", text: "same" }]);
  });
});

async function device() {
  const lumen = createLumen(nodeDriver());
  await lumen.start();
  await lumen.continueSignedOut();
  return lumen;
}

const allOps = async (l: Lumen): Promise<Op[]> =>
  (await l.db.select().from(ops)).map((r) => ({ id: r.id, table: r.table_name, record_id: r.record_id, path: r.path, value: r.value, hlc: r.hlc, device_id: r.device_id }) as Op);

describe("making pages", () => {
  it("keeps every new page even when the caller's copy of the workspace is stale", async () => {
    const lumen = await device();
    const stale = (await lumen.getSpace())!;
    const a = await lumen.createPage(stale, null);
    const b = await lumen.createPage(stale, null);
    expect((await lumen.getSpace())!.pages).toEqual([...stale.pages, a, b]);
  });
});

describe("moving pages", () => {
  it("places a page before or after a sibling, ignoring trashed pages for numbers", async () => {
    const lumen = await device();
    const space = await lumen.getSpace();
    const a = await lumen.createPage(space!, null);
    const gone = await lumen.createPage((await lumen.getSpace())!, null);
    const b = await lumen.createPage((await lumen.getSpace())!, null);
    await lumen.setPageAlive(gone, false);
    const welcome = (await lumen.getSpace())!.pages[0]!;
    await lumen.movePage(b, null, { before: a });
    expect((await lumen.getSpace())!.pages).toEqual([welcome, b, a, gone]);
    await lumen.movePage(welcome, null, { after: a });
    expect((await lumen.getSpace())!.pages).toEqual([b, a, welcome, gone]);
    // 1 = before the second alive page; the trashed one isn't counted.
    await lumen.movePage(gone, null, { before: a });
    await lumen.movePage(b, null, 1);
    expect((await lumen.getSpace())!.pages).toEqual([gone, a, b, welcome]);
  });
});

describe("project templates", () => {
  it("has unique ids, known groups and icons, and well-formed nodes", () => {
    const ids = PROJECT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(TEMPLATE_GROUPS.map((g) => g.id));
    const icons = (nodes: TemplateNode[]): string[] => nodes.flatMap((n) => [...(n.icon ? [n.icon] : []), ...icons(n.children ?? [])]);
    for (const t of PROJECT_TEMPLATES) {
      expect(groups.has(t.group), t.id).toBe(true);
      for (const name of [t.icon, ...icons([...t.draft, ...t.research, ...t.notes])]) expect(ICON_NODES[name as keyof typeof ICON_NODES], `${t.id}: ${name}`).toBeDefined();
      expect(new Set(t.statuses.map((x) => x.id)).size).toBe(t.statuses.length);
      // Only folders have children.
      const check = (nodes: TemplateNode[]) => nodes.forEach((n) => (expect(!n.children || !!n.folder, `${t.id}: ${n.title}`).toBe(true), check(n.children ?? [])));
      check([...t.draft, ...t.research, ...t.notes]);
    }
    for (const g of TEMPLATE_GROUPS) expect(PROJECT_TEMPLATES.some((t) => t.group === g.id), g.id).toBe(true);
  });

  it("falls back to each kind's default, and outlines the draft", () => {
    expect(templateFor({ kind: "screenplay" }).id).toBe("screenplay");
    expect(templateFor({ template: "nope", kind: "article" }).id).toBe("blog");
    expect(templateFor({}).id).toBe("novel");
    expect(templateOutline(templateFor({ template: "novel" }))).toEqual([
      { title: "Part One", folder: true, depth: 0 },
      { title: "Chapter 1", folder: true, depth: 1 },
      { title: "Opening scene", folder: false, depth: 2, synopsis: "Where we meet the hero, and what's wrong with their world." },
    ]);
    expect(templateOutline(templateFor({ template: "blank" }))).toEqual([]);
  });
});

describe("writing client", () => {
  it("makes a project from a template, with a binder of roots, folders and documents", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.createProject(space.id, { title: "The Long Night", kind: "novel" });
    const projects = await lumen.writing.projects();
    expect(projects.map((p) => p.title)).toEqual(["The Long Night"]);
    expect(projects[0]!.meta.statuses.length).toBeGreaterThan(2);

    const b = (await lumen.writing.binder(id))!;
    expect(b.roots.draft?.title).toBe("Draft");
    expect(b.roots.research?.folder).toBe(true);
    const chapter = b.roots.draft!.children[0]!.children[0]!;
    expect(chapter).toMatchObject({ title: "Chapter 1", folder: true });
    const scene = chapter.children[0]!;
    expect(scene.details.synopsis).toMatch(/hero/);
    // Character sheets have starter text but stay out of the manuscript.
    const character = b.roots.notes!.children[0]!.children[0]!;
    expect(character.words).toBeGreaterThan(0);
    expect(character.details.include).toBe(false);
    expect(await lumen.writing.projectOf(scene.id)).toMatchObject({ id });
  });

  it("makes a project from a picked template, or a blank one of any kind", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const tv = await lumen.writing.createProject(space.id, { title: "Pilot", template: "tv-episode" });
    let b = (await lumen.writing.binder(tv))!;
    expect(b.project.meta.kind).toBe("screenplay");
    expect(b.project.icon).toBe("monitor");
    expect(b.roots.draft!.children.map((n) => n.title)).toEqual(["Cold open", "Act One", "Act Two", "Act Three", "Act Four", "Tag"]);

    const blank = await lumen.writing.createProject(space.id, { title: "Mine", template: "blank", kind: "screenplay" });
    b = (await lumen.writing.binder(blank))!;
    expect(b.project.meta.kind).toBe("screenplay");
    expect(b.project.icon).toBe("clapperboard");
    expect(b.project.meta.labels).toEqual([]);
    for (const root of ["draft", "research", "notes"] as const) expect(b.roots[root]!.children).toEqual([]);
    expect(b.draftWords).toBe(0);
    expect(await lumen.writing.progress(blank)).toMatchObject({ total: 0 });
    // A blank project still takes documents.
    const doc = await lumen.writing.addDocument(b.roots.draft!.id, { title: "Scene 1" });
    expect((await lumen.writing.binder(blank))!.roots.draft!.children.map((n) => n.id)).toEqual([doc]);
  });

  it("adds, moves and counts documents", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.createProject(space.id, { title: "Essays", kind: "article" });
    let b = (await lumen.writing.binder(id))!;
    const draft = b.roots.draft!;
    const first = draft.children[0]!.id;
    const second = await lumen.writing.addDocument(draft.id, { title: "Second" });
    const zeroth = await lumen.writing.addDocument(draft.id, { title: "Zeroth" }, 0);
    await lumen.writeMarkdown(second, "One two three four five.");
    await lumen.writing.setDetails(first, { include: false });
    await lumen.writeMarkdown(first, "Left out of the count.");
    b = (await lumen.writing.binder(id))!;
    expect(b.roots.draft!.children.map((c) => c.id)).toEqual([zeroth, first, second]);
    expect(b.draftWords).toBe(5);

    await lumen.writing.moveNode(second, draft.id, { before: zeroth });
    b = (await lumen.writing.binder(id))!;
    expect(b.roots.draft!.children.map((c) => c.id)).toEqual([second, zeroth, first]);
    // Roots stay put.
    await lumen.writing.moveNode(b.roots.notes!.id, draft.id);
    expect((await lumen.writing.binder(id))!.roots.notes).toBeDefined();
  });

  it("records today's words per device, so two devices add up", async () => {
    const a = await device();
    const space = (await a.getSpace())!;
    const id = await a.writing.createProject(space.id, { title: "Book", kind: "article" });
    const doc = (await a.writing.binder(id))!.roots.draft!.children[0]!.id;
    await a.writing.recordWords(id);
    await a.writeMarkdown(doc, "one two three");
    const p = (await a.writing.recordWords(id))!;
    expect(p.today).toBe(3);

    const b = createLumen(nodeDriver());
    await b.start();
    await b.store.commit(await allOps(a), { remote: true });
    await b.writing.recordWords(id);
    await b.writeMarkdown(doc, "four five");
    expect((await b.writing.recordWords(id))!.today).toBe(5);
    await a.store.commit(await allOps(b), { remote: true });
    expect((await a.writing.progress(id))!.today).toBe(5);
  });

  it("merges a synopsis from one device with a status from another", async () => {
    const a = await device();
    const space = (await a.getSpace())!;
    const id = await a.writing.createProject(space.id, { title: "Book", kind: "novel" });
    const doc = (await a.writing.binder(id))!.roots.draft!.children[0]!.children[0]!.children[0]!.id;
    const b = createLumen(nodeDriver());
    await b.start();
    await b.store.commit(await allOps(a), { remote: true });
    await a.writing.setDetails(doc, { synopsis: "From the desk" });
    await b.writing.setDetails(doc, { status: "revised", keywords: ["storm", " storm ", "night"] });
    await a.store.commit(await allOps(b), { remote: true });
    await b.store.commit(await allOps(a), { remote: true });
    for (const l of [a, b]) expect((await l.writing.binder(id))!.byId.get(doc)!.details).toMatchObject({ synopsis: "From the desk", status: "revised", keywords: ["storm", "night"] });
  });

  it("takes, compares and restores snapshots without them showing in the page", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.createProject(space.id, { title: "Book", kind: "article" });
    const doc = (await lumen.writing.binder(id))!.roots.draft!.children[0]!.id;
    await lumen.writeMarkdown(doc, "The cat sat.");
    const snap = await lumen.writing.takeSnapshot(doc, "First go");
    await lumen.writeMarkdown(doc, "The dog ran.", "replace");
    expect((await lumen.writing.snapshots(doc)).map((s) => [s.name, s.words])).toEqual([["First go", 3]]);
    expect(await lumen.writing.compareSnapshot(snap)).toEqual({ before: "The cat sat.", now: "The dog ran." });

    // An editor session doesn't see (or delete) snapshots.
    const session = await lumen.openPage(doc);
    expect([...session.blocks.values()].some((b) => b.type === "snapshot")).toBe(false);
    session.close();

    await lumen.writing.restoreSnapshot(snap);
    expect((await lumen.writing.compareSnapshot(snap))!.now).toBe("The cat sat.");
    expect((await lumen.writing.snapshots(doc)).map((s) => s.name)).toEqual(["Before restoring", "First go"]);
    // The restored page edits normally.
    const again = await lumen.openPage(doc);
    expect(again.blocks.size).toBe(1);
    again.close();
  });
});

describe("tasks client", () => {
  it("quick-adds into the Inbox, ticks, repeats and moves tasks", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const id = await lumen.tasks.quickAdd(space.id, "Water plants every week #home !1");
    let { lists, tasks } = await lumen.tasks.load();
    expect(lists.map((l) => [l.name, l.inbox])).toEqual([["Inbox", true]]);
    const t = tasks.find((x) => x.id === id)!;
    expect(t).toMatchObject({ title: "Water plants", repeat: "weekly", tags: ["home"], priority: 1, done: false });
    const due = t.due!;

    // A repeating task moves on.
    await lumen.tasks.toggleTask(id);
    const moved = (await lumen.tasks.getTask(id))!;
    expect(moved.done).toBe(false);
    expect(moved.due! > due).toBe(true);

    // Steps sit under their task; lists keep their order.
    const shop = await lumen.tasks.createList(space.id, "Shopping");
    const milk = await lumen.tasks.createTask(shop, { title: "Milk" });
    const eggs = await lumen.tasks.createTask(shop, { title: "Eggs" }, 0);
    const step = await lumen.tasks.createTask(milk, { title: "Oat milk" });
    ({ lists, tasks } = await lumen.tasks.load());
    expect(lists.map((l) => l.name)).toEqual(["Inbox", "Shopping"]);
    expect(tasks.filter((x) => x.listId === shop).map((x) => [x.title, x.parentId])).toEqual([
      ["Eggs", null],
      ["Milk", null],
      ["Oat milk", milk],
    ]);
    await lumen.tasks.moveTask(eggs, shop, 1);
    expect((await lumen.tasks.load()).lists.find((l) => l.id === shop)!.taskIds).toEqual([milk, eggs]);
    await lumen.tasks.moveTask(milk, step).catch((e: Error) => expect(e.message).toMatch(/inside itself/));
    await lumen.tasks.toggleTask(eggs);
    expect((await lumen.tasks.getTask(eggs))!.done).toBe(true);
  });

  it("makes the same Inbox on two offline devices", async () => {
    const a = await device();
    const space = (await a.getSpace())!;
    const b = createLumen(nodeDriver());
    await b.start();
    await b.store.commit(await allOps(a), { remote: true });
    await a.tasks.quickAdd(space.id, "From A");
    await b.tasks.quickAdd(space.id, "From B");
    await a.store.commit(await allOps(b), { remote: true });
    const { lists } = await a.tasks.load();
    expect(lists.length).toBe(1);
  });

  it("puts tasks with a day on the calendar and gathers to-dos from pages", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    await lumen.tasks.quickAdd(space.id, "Dentist 2026-12-10 3pm");
    const occ = await lumen.calendar.between("2026-12-10", "2026-12-10");
    expect(occ.map((o) => [o.event.title, o.event.time])).toContainEqual(["Dentist", "15:00"]);
    // The welcome page has four to-dos.
    const todos = await lumen.tasks.fromNotes();
    expect(todos.length).toBe(4);
    await lumen.tasks.checkNoteTodo(todos[0]!.id);
    expect((await lumen.tasks.fromNotes()).length).toBe(3);
  });

  it("keeps the modes choice and refuses an empty one", async () => {
    const lumen = await device();
    expect(lumen.profile.modes()).toBeNull();
    await lumen.profile.setModes({ tasks: true, notes: false, writing: true });
    // Documents and Reading are written out too (Documents follows Notes or Writing, Reading is on).
    expect(lumen.profile.modes()).toEqual({ tasks: true, notes: false, writing: true, documents: true, reading: true });
    await expect(lumen.profile.setModes({ tasks: false, notes: false, writing: false, documents: false, reading: false })).rejects.toThrow();
    // Reading alone is a choice.
    await lumen.profile.setModes({ tasks: false, notes: false, writing: false, documents: false, reading: true });
    expect(lumen.profile.modes()?.reading).toBe(true);
  });
});

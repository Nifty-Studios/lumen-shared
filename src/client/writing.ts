// Writing projects on the device (see ../writing for the model). A project is an ordinary page
// tree, so it syncs, shares and searches like any page; this adds the binder view, document
// details, snapshots and the word history on top.

import { and, eq, sql } from "drizzle-orm";
import type { Block as EditorBlock, PartialBlock } from "@blocknote/core";
import { canEdit } from "../account";
import { today as todayYmd } from "../calendar";
import { uuidv7 } from "../ids";
import type { Json } from "../model";
import type { FieldChange } from "../ops";
import { plainText, richText } from "../text";
import { block, meta, type Block, type Space } from "../schema/client";
import {
  dailyWords,
  DEFAULT_TARGET,
  DETAIL_FIELDS,
  goalProgress,
  readDetails,
  readHistory,
  readProject,
  readTarget,
  ROOTS,
  templateFor,
  textStats,
  type BinderRoot,
  type DocDetails,
  type GoalProgress,
  type ProjectKind,
  type ProjectMeta,
  type ProjectTarget,
  type TemplateNode,
} from "../writing";
import type { CompileSource, SourceNode } from "../compile";
import { parseFountain } from "../compile/fountain";
import { byAuthor, emptySource, parseBibtex, type Source } from "../writing/cite";
import type { LocalStore } from "./store";
import { editorDoc, pageTitle, type Workspace } from "./workspace";

export interface Project {
  id: string;
  spaceId: string;
  title: string;
  meta: ProjectMeta;
  target: ProjectTarget;
  icon: string | null;
  lastEdited: number;
  editable: boolean;
}

export interface BinderNode {
  id: string;
  title: string;
  /** Roots and folders hold documents; a folder can carry text of its own too. */
  folder: boolean;
  root: BinderRoot | null;
  icon: string | null;
  details: DocDetails;
  /** Words in this document's own text. */
  words: number;
  /** Words here and in everything inside. */
  totalWords: number;
  children: BinderNode[];
  lastEdited: number;
}

export interface Binder {
  project: Project;
  roots: Record<BinderRoot, BinderNode | undefined>;
  /** Every node by id. */
  byId: Map<string, BinderNode>;
  /** Draft words (what the target counts). */
  draftWords: number;
}

export interface Snapshot {
  id: string;
  docId: string;
  name: string;
  takenAt: number;
  words: number;
}

const BASELINE = "writing_baseline";

/** "INT. KITCHEN - NIGHT" → "Int. Kitchen - Night", for binder titles. */
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s.(/-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());

/** Where a moved page goes among its new siblings (see Workspace.movePage). */
export type Position = number | { before: string } | { after: string };

/** The text of a page's own blocks (not its sub-pages), one line per block. */
export function pageText(page: Block, blocks: Map<string, Block>): string {
  const lines: string[] = [];
  const walk = (ids: string[], seen: Set<string>) => {
    for (const id of ids) {
      const b = blocks.get(id);
      if (!b || !b.alive || b.type === "page" || b.type === "snapshot" || seen.has(id)) continue;
      seen.add(id);
      const t = plainText(b.properties.title as never);
      if (t) lines.push(t);
      walk(b.content, seen);
    }
  };
  walk(page.content, new Set());
  return lines.join("\n");
}

const iconOf = (f: Record<string, Json | undefined>) => {
  const i = f.icon as { type?: string; name?: string } | undefined;
  return i && i.type === "icon" && typeof i.name === "string" ? i.name : null;
};

export function createWriting(store: LocalStore, workspace: Workspace) {
  const { db, write } = store;
  const touch = (): FieldChange => ({ path: ["last_edited_time"], value: Date.now() });

  async function roles() {
    return new Map((await workspace.listSpaces()).map((s) => [s.space.id, s.role]));
  }

  function toProject(b: Block, editable: boolean): Project | undefined {
    const m = readProject(b.format);
    if (!m) return undefined;
    return { id: b.id, spaceId: b.space_id, title: pageTitle(b), meta: m, target: readTarget(b.properties), icon: iconOf(b.format), lastEdited: b.last_edited_time, editable };
  }

  /** Every project the person can open, most recently edited first. */
  async function projects(): Promise<Project[]> {
    const r = await roles();
    const rows = (await db.all(sql`SELECT id FROM block WHERE type = 'page' AND alive = 1 AND json_extract(format, '$.project') IS NOT NULL`)) as [string][];
    const out: Project[] = [];
    for (const [id] of rows) {
      const b = await workspace.getBlock(id);
      const role = b && r.get(b.space_id);
      const p = b && role ? toProject(b, canEdit(role)) : undefined;
      if (p) out.push(p);
    }
    return out.sort((a, b) => b.lastEdited - a.lastEdited);
  }

  /** The project a page belongs to (the page itself, or the nearest project above it). */
  async function projectOf(pageId: string): Promise<Project | undefined> {
    const seen = new Set<string>();
    for (let cur = await workspace.getBlock(pageId); cur && !seen.has(cur.id); cur = cur.parent_table === "block" ? await workspace.getBlock(cur.parent_id) : undefined) {
      seen.add(cur.id);
      if (readProject(cur.format)) return toProject(cur, canEdit(await workspace.roleOf(cur.id)));
    }
    return undefined;
  }

  /** Every alive block under a project, by id (one query). */
  async function projectBlocks(projectId: string): Promise<Map<string, Block>> {
    const ids = (await db.all(sql`
      WITH RECURSIVE tree(id) AS (
        SELECT id FROM block WHERE parent_id = ${projectId} AND alive = 1
        UNION SELECT block.id FROM block JOIN tree ON block.parent_id = tree.id WHERE block.alive = 1 AND block.type != 'snapshot'
      ) SELECT id FROM tree
    `)) as [string][];
    const out = new Map<string, Block>();
    // Chunked: SQLite caps the number of bound values.
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500).map(([id]) => id);
      const rows = await db.select().from(block).where(sql`${block.id} IN (${sql.join(chunk.map((c) => sql`${c}`), sql`, `)})`);
      for (const r of rows) out.set(r.id, r);
    }
    return out;
  }

  /** The project's binder: roots, folders and documents with their details and word counts. */
  async function binder(projectId: string): Promise<Binder | undefined> {
    const projectBlock = await workspace.getBlock(projectId);
    if (!projectBlock) return undefined;
    const project = toProject(projectBlock, canEdit(await workspace.roleOf(projectId)));
    if (!project) return undefined;
    const blocks = await projectBlocks(projectId);
    const byId = new Map<string, BinderNode>();
    const build = (page: Block, root: BinderRoot | null, seen: Set<string>): BinderNode => {
      const words = textStats(pageText(page, blocks)).words;
      const children = page.content.flatMap((id) => {
        const c = blocks.get(id);
        return c && c.type === "page" && !seen.has(id) ? [build(c, null, new Set(seen).add(id))] : [];
      });
      const node: BinderNode = {
        id: page.id,
        title: pageTitle(page),
        folder: root !== null || page.format.folder === true,
        root,
        icon: iconOf(page.format),
        details: readDetails(page.properties),
        words,
        totalWords: words + children.reduce((a, c) => a + c.totalWords, 0),
        children,
        lastEdited: page.last_edited_time,
      };
      byId.set(node.id, node);
      return node;
    };
    const roots: Record<BinderRoot, BinderNode | undefined> = { draft: undefined, research: undefined, notes: undefined };
    for (const id of projectBlock.content) {
      const page = blocks.get(id);
      const r = page?.format.binder_root;
      if (page && page.type === "page" && (r === "draft" || r === "research" || r === "notes") && !roots[r]) roots[r] = build(page, r, new Set([id]));
    }
    // The draft total counts what goes into the manuscript.
    const included = (n: BinderNode): number => (n.details.include ? n.words : 0) + n.children.reduce((a, c) => a + included(c), 0);
    return { project, roots, byId, draftWords: roots.draft ? included(roots.draft) : 0 };
  }

  /** Makes a binder node (a folder or a document) and its starter text. */
  async function addNode(s: Space, parentId: string, node: TemplateNode, root?: BinderRoot): Promise<string> {
    const id = await workspace.createPage(s, parentId);
    const format: FieldChange[] = [];
    if (node.folder) format.push({ path: ["format", "folder"], value: true });
    if (root) format.push({ path: ["format", "binder_root"], value: root });
    if (node.icon) format.push({ path: ["format", "icon"], value: { type: "icon", name: node.icon } });
    const details: Record<string, Json> = {};
    if (node.synopsis) details.synopsis = node.synopsis;
    if (node.include === false) details.include = false;
    // One write: the title and details go inside the whole properties object.
    const properties: Record<string, Json> = { title: richText(node.title) };
    if (Object.keys(details).length) properties.writing = details;
    await write([{ table: "block", id, changes: [{ path: ["properties"], value: properties }, ...format] }]);
    if (node.text) await workspace.writeMarkdown(id, node.text, "append");
    for (const child of node.children ?? []) await addNode(s, id, child);
    return id;
  }

  async function spaceOf(spaceId: string): Promise<Space> {
    const s = (await workspace.listSpaces()).find((x) => x.space.id === spaceId);
    if (!s) throw new Error("That workspace isn't on this device.");
    if (!canEdit(s.role)) throw new Error("You can only view this workspace.");
    return s.space;
  }

  async function readBaseline(): Promise<Record<string, { day: string; start: number }>> {
    const raw = (await db.select().from(meta).where(eq(meta.key, BASELINE)))[0]?.value;
    try {
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  const isSource = (b: Block) => b.type === "page" && b.alive && !!b.properties.source && typeof b.properties.source === "object";
  const toSourceRecord = (b: Block): Source => ({ ...emptySource(), ...(b.properties.source as unknown as Source) });

  async function sourcesOf(projectId: string): Promise<(Source & { id: string })[]> {
    const blocks = await projectBlocks(projectId);
    return [...blocks.values()]
      .filter(isSource)
      .map((b) => ({ ...toSourceRecord(b), id: b.id }))
      .sort(byAuthor);
  }

  async function saveSource(projectId: string, source: Source, pageId?: string): Promise<string> {
    const title = `${source.authors[0]?.split(",")[0] ?? "Untitled"}${source.year ? ` (${source.year})` : ""}: ${source.title || "Untitled"}`;
    if (pageId) {
      await write([
        {
          table: "block",
          id: pageId,
          changes: [
            { path: ["properties", "source"], value: source as unknown as Json },
            { path: ["properties", "title"], value: richText(title) },
            { path: ["last_edited_time"], value: Date.now() },
          ],
        },
      ]);
      return pageId;
    }
    const b = await binder(projectId);
    const research = b?.roots.research;
    if (!b || !research) throw new Error("This project has no Research folder.");
    const folder = research.children.find((c) => c.folder && /^sources$/i.test(c.title));
    const s = await spaceOf(b.project.spaceId);
    const folderId = folder?.id ?? (await addNode(s, research.id, { title: "Sources", folder: true, icon: "library" }));
    const id = await addNode(s, folderId, { title, include: false });
    await write([{ table: "block", id, changes: [{ path: ["properties", "source"], value: source as unknown as Json }] }]);
    return id;
  }

  /** Freezes the document as it is now. */
  async function takeSnapshot(docId: string, name = ""): Promise<string> {
    const page = await workspace.getBlock(docId);
    if (!page) throw new Error("That document is gone.");
    const blocks = await workspace.loadPageBlocks(docId);
    const text = pageText(page, blocks);
    const now = Date.now();
    const id = uuidv7();
    const fields: Record<string, Json> = {
      space_id: page.space_id,
      type: "snapshot",
      properties: {
        title: richText(name.trim() || new Date(now).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })),
        taken_at: now,
        words: textStats(text).words,
        text,
        doc: editorDoc(page, blocks) as unknown as Json,
        page_title: pageTitle(page),
      },
      content: [],
      format: {},
      parent_id: docId,
      parent_table: "block",
      collection_id: null,
      alive: true,
      created_time: now,
      last_edited_time: now,
    };
    await write([{ table: "block", id, changes: Object.entries(fields).map(([f, value]) => ({ path: [f], value })) }]);
    return id;
  }

  return {
    projects,
    projectOf,
    binder,

    /** The Draft with every document's blocks, for compile (see ../compile). */
    async compileSource(projectId: string): Promise<CompileSource | undefined> {
      const b = await binder(projectId);
      if (!b) return undefined;
      const blocks = await projectBlocks(projectId);
      const toSource = (n: BinderNode): SourceNode[] => {
        const page = blocks.get(n.id);
        return page ? [{ id: n.id, title: n.title, folder: n.folder, include: n.details.include, page, children: n.children.flatMap(toSource) }] : [];
      };
      const sources = [...blocks.values()].filter(isSource).map(toSourceRecord);
      return { title: b.project.title, kind: b.project.meta.kind, draft: (b.roots.draft?.children ?? []).flatMap(toSource), blocks, sources };
    },

    /**
     * A Fountain screenplay as a new screenplay project: one document per scene, in Act One,
     * each line as its script element. Returns the project id.
     */
    async importFountain(spaceId: string, source: string, fallbackTitle = "Imported script"): Promise<string> {
      const script = parseFountain(source);
      const id = await this.createProject(spaceId, { title: script.title || fallbackTitle, kind: "screenplay" });
      const b = await binder(id);
      const draft = b?.roots.draft;
      if (!draft) return id;
      // The template's starter scene goes; the script's scenes take its place in Act One.
      const act = draft.children[0] ?? draft;
      for (const starter of act.children) await workspace.setPageAlive(starter.id, false);
      const s = await spaceOf(spaceId);
      const TYPE = { scene: "scene_heading", action: "action", character: "character", parenthetical: "parenthetical", dialogue: "dialogue", transition: "transition" } as const;
      for (const [n, scene] of script.scenes.entries()) {
        const docId = await addNode(s, act.id, { title: scene.heading ? titleCase(scene.heading) : n === 0 ? "Opening" : `Scene ${n + 1}` });
        const now = Date.now();
        const lines = [...(scene.heading ? [{ element: "scene" as const, text: scene.heading }] : []), ...scene.lines];
        const ids = lines.map(() => uuidv7());
        await write([
          ...lines.map((l, i) => ({
            table: "block" as const,
            id: ids[i]!,
            changes: Object.entries({
              space_id: spaceId,
              type: TYPE[l.element],
              properties: { title: richText(l.text) },
              content: [],
              format: {},
              parent_id: docId,
              parent_table: "block",
              collection_id: null,
              alive: true,
              created_time: now,
              last_edited_time: now,
            } as Record<string, Json>).map(([f, value]) => ({ path: [f], value })),
          })),
          { table: "block", id: docId, changes: [{ path: ["content"], value: ids }] },
        ]);
      }
      return id;
    },

    // ---- sources (citations) -----------------------------------------------------------

    /** The project's sources: pages anywhere in it carrying `properties.source`. */
    sources: (projectId: string) => sourcesOf(projectId),

    /** Adds a source (in Research › Sources, made if needed) or updates one; returns its page id. */
    saveSource,

    /** Adds every entry of a .bib file that isn't there yet (by key). Returns how many were added. */
    async importBibtex(projectId: string, text: string): Promise<number> {
      const have = new Set((await sourcesOf(projectId)).map((x) => x.key));
      let added = 0;
      for (const src of parseBibtex(text)) {
        if (have.has(src.key)) continue;
        await saveSource(projectId, src);
        have.add(src.key);
        added++;
      }
      return added;
    },

    /** Is this page a project (format.project)? */
    isProject: (page: Pick<Block, "format">) => !!readProject(page.format),

    /**
     * A new project from a template (PROJECT_TEMPLATES id), or from its kind's default template;
     * returns the project id. With both, `kind` wins over the template's (a blank screenplay).
     */
    async createProject(spaceId: string, input: { title: string; kind?: ProjectKind; template?: string }): Promise<string> {
      const s = await spaceOf(spaceId);
      const t = templateFor(input);
      const kind = input.kind ?? t.kind;
      const id = await workspace.createPage(s, null);
      const kindIcon = t.id === "blank" ? { novel: "book-open", nonfiction: "graduation-cap", screenplay: "clapperboard", article: "newspaper" }[kind] : t.icon;
      await write([
        {
          table: "block",
          id,
          changes: [
            { path: ["properties"], value: { title: richText(input.title.trim() || "Untitled project"), target: { words: 0, deadline: null, session: 0, rest_days: [] } } },
            { path: ["format"], value: { icon: { type: "icon", name: kindIcon }, project: { kind, labels: t.labels, statuses: t.statuses } as unknown as Json } },
          ],
        },
      ]);
      // getSpace re-read: createPage changed `pages`.
      const fresh = await spaceOf(spaceId);
      for (const r of ROOTS) await addNode(fresh, id, { title: r.title, icon: r.icon, folder: true, children: t[r.id] }, r.id);
      return id;
    },

    /** Adds a document or folder under `parentId`, placed by `at` (see movePage; default: the end). */
    async addDocument(parentId: string, input: { title?: string; folder?: boolean } = {}, at?: Position): Promise<string> {
      const parent = await workspace.getBlock(parentId);
      if (!parent) throw new Error("That folder is gone.");
      const s = await spaceOf(parent.space_id);
      const id = await addNode(s, parentId, { title: input.title ?? (input.folder ? "New folder" : "Untitled"), folder: !!input.folder });
      if (at !== undefined) await workspace.movePage(id, parentId, at);
      return id;
    },

    /** Moves a binder node under another, placed by `at` (see movePage; default the end). Roots don't move. */
    async moveNode(id: string, to: string, at?: Position) {
      const b = await workspace.getBlock(id);
      if (!b || b.format.binder_root) return;
      await workspace.movePage(id, to, at);
    },

    setFolder: (id: string, folder: boolean) => write([{ table: "block", id, changes: [{ path: ["format", "folder"], value: folder }, touch()] }]),

    /** Changes some of a document's details; each field merges on its own. */
    async setDetails(id: string, details: Partial<DocDetails>) {
      const changes: FieldChange[] = [];
      for (const [k, v] of Object.entries(details) as [keyof DocDetails, Json][]) {
        if (v === undefined) continue;
        const value = k === "keywords" ? [...new Set((v as string[]).map((x) => x.trim()).filter(Boolean))] : k === "target" ? Math.max(0, Math.round(Number(v) || 0)) : v;
        changes.push({ path: ["properties", "writing", DETAIL_FIELDS[k]], value });
      }
      if (changes.length) await write([{ table: "block", id, changes: [...changes, touch()] }]);
    },

    /** The project's kind, labels and statuses. */
    async setProjectMeta(id: string, m: Partial<ProjectMeta>) {
      const changes: FieldChange[] = [];
      if (m.kind) changes.push({ path: ["format", "project", "kind"], value: m.kind });
      if (m.labels) changes.push({ path: ["format", "project", "labels"], value: m.labels as unknown as Json });
      if (m.statuses) changes.push({ path: ["format", "project", "statuses"], value: m.statuses as unknown as Json });
      if (changes.length) await write([{ table: "block", id, changes: [...changes, touch()] }]);
    },

    async setTarget(id: string, t: Partial<ProjectTarget>) {
      const changes: FieldChange[] = [];
      const put = (k: string, value: Json) => changes.push({ path: ["properties", "target", k], value });
      if (t.words !== undefined) put("words", Math.max(0, Math.round(t.words)));
      if (t.deadline !== undefined) put("deadline", t.deadline);
      if (t.session !== undefined) put("session", Math.max(0, Math.round(t.session)));
      if (t.restDays !== undefined) put("rest_days", [...new Set(t.restDays)].sort());
      if (changes.length) await write([{ table: "block", id, changes }]);
    },

    /**
     * Counts the draft and records today's words for this device (words added since the day's
     * first count here, never below zero). Call it after saves; it's cheap enough to debounce at
     * a few seconds. Returns where the project stands.
     */
    async recordWords(projectId: string, now = Date.now()): Promise<GoalProgress | undefined> {
      const b = await binder(projectId);
      if (!b) return undefined;
      const day = todayYmd(now);
      const baselines = await readBaseline();
      let base = baselines[projectId];
      if (!base || base.day !== day) {
        base = { day, start: b.draftWords };
        baselines[projectId] = base;
        await db
          .insert(meta)
          .values({ key: BASELINE, value: JSON.stringify(baselines) })
          .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(baselines) } });
      }
      const written = Math.max(0, b.draftWords - base.start);
      const page = await workspace.getBlock(projectId);
      const history = readHistory(page?.format ?? {});
      const mine = history[day]?.[store.deviceId] ?? 0;
      if (written !== mine && b.project.editable) {
        await write([{ table: "block", id: projectId, changes: [{ path: ["format", "history", day, store.deviceId], value: written }] }]);
        history[day] = { ...history[day], [store.deviceId]: written };
      }
      return goalProgress(b.draftWords, b.project.target, dailyWords(history), day);
    },

    /** Where the project stands now, without recording anything. */
    async progress(projectId: string): Promise<GoalProgress | undefined> {
      const b = await binder(projectId);
      const page = await workspace.getBlock(projectId);
      if (!b || !page) return undefined;
      return goalProgress(b.draftWords, b.project.target, dailyWords(readHistory(page.format)));
    },

    /** Words per day for the stats chart, oldest first. */
    async history(projectId: string): Promise<{ day: string; words: number }[]> {
      const page = await workspace.getBlock(projectId);
      return [...dailyWords(readHistory(page?.format ?? {}))].map(([day, words]) => ({ day, words })).sort((a, b) => a.day.localeCompare(b.day));
    },

    // ---- snapshots --------------------------------------------------------------------------

    async snapshots(docId: string): Promise<Snapshot[]> {
      const rows = await db
        .select()
        .from(block)
        .where(and(eq(block.parent_id, docId), eq(block.type, "snapshot"), eq(block.alive, true)));
      return rows
        .map((r) => {
          const p = r.properties as Record<string, Json | undefined>;
          return { id: r.id, docId, name: plainText(r.properties.title) || "Snapshot", takenAt: typeof p.taken_at === "number" ? p.taken_at : r.created_time, words: typeof p.words === "number" ? p.words : 0 };
        })
        .sort((a, b) => b.takenAt - a.takenAt);
    },

    takeSnapshot,

    /** The snapshot's text and the document's text now, for comparing. */
    async compareSnapshot(snapshotId: string): Promise<{ before: string; now: string } | undefined> {
      const snap = await workspace.getBlock(snapshotId);
      if (!snap || snap.type !== "snapshot") return undefined;
      const page = await workspace.getBlock(snap.parent_id);
      if (!page) return undefined;
      return { before: String((snap.properties as Record<string, Json>).text ?? ""), now: pageText(page, await workspace.loadPageBlocks(page.id)) };
    },

    /** Puts the document back as it was in the snapshot (after snapshotting how it is now). */
    async restoreSnapshot(snapshotId: string) {
      const snap = await workspace.getBlock(snapshotId);
      if (!snap || snap.type !== "snapshot") throw new Error("That snapshot is gone.");
      const doc = (snap.properties as Record<string, Json>).doc as unknown as PartialBlock[] | undefined;
      if (!Array.isArray(doc)) throw new Error("This snapshot can't be restored.");
      await takeSnapshot(snap.parent_id, "Before restoring");
      const session = await workspace.openPage(snap.parent_id);
      try {
        await session.save(doc as unknown as EditorBlock[]);
      } finally {
        session.close();
      }
    },

    deleteSnapshot: (id: string) => write([{ table: "block", id, changes: [{ path: ["alive"], value: false }, touch()] }]),

    defaultTarget: DEFAULT_TARGET,
  };
}

export type WritingApi = ReturnType<typeof createWriting>;

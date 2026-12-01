// Tasks on the device. A list is a `task_list` block directly in its workspace (parent_table
// "space", never in `space.pages`); its tasks are `task` blocks under it, in its `content`
// order; a task's steps are `task` blocks under the task. So everything syncs, merges per
// field and follows workspace roles like pages do. Each workspace has an Inbox list with a
// fixed id (`inboxId`), so two offline devices that both make it make the same one.

import { and, eq, inArray } from "drizzle-orm";
import { canEdit } from "../account";
import { isHm, isYmd } from "../calendar";
import { uuidv7 } from "../ids";
import type { Json } from "../model";
import { setPath, type FieldChange, type RecordWrite } from "../ops";
import { plainText, richText } from "../text";
import { block, type Block } from "../schema/client";
import { completion, inboxId, isPriority, normalizeTag, parseQuickAdd, type Repeat, type Task, type TaskList } from "../tasks";
import type { LocalStore } from "./store";
import type { Workspace } from "./workspace";

export type TaskInput = Partial<Pick<Task, "title" | "due" | "time" | "repeat" | "until" | "reminders" | "priority" | "notes" | "tags" | "done">>;

/** An unticked to-do inside a page, shown with tasks under "From your notes". */
export interface NoteTodo {
  id: string;
  pageId: string;
  pageTitle: string;
  title: string;
  spaceId: string;
}

const REPEATS: Repeat[] = ["none", "daily", "weekly", "monthly", "yearly"];

function toTask(b: Block, listId: string, editable: boolean): Task {
  const p = b.properties as Record<string, Json | undefined>;
  const due = isYmd(p.due) ? p.due : null;
  return {
    id: b.id,
    spaceId: b.space_id,
    listId,
    parentId: null,
    title: plainText(b.properties.title),
    done: p.done === true,
    doneAt: typeof p.done_at === "number" ? p.done_at : null,
    due,
    time: due && isHm(p.time) ? p.time : null,
    repeat: REPEATS.includes(p.repeat as Repeat) ? (p.repeat as Repeat) : "none",
    until: isYmd(p.until) ? p.until : null,
    anchor: isYmd(p.anchor) ? p.anchor : null,
    reminders: Array.isArray(p.reminders) ? p.reminders.filter((m): m is number => typeof m === "number" && m >= 0) : [],
    priority: isPriority(p.priority) ? p.priority : 0,
    notes: typeof p.notes === "string" ? p.notes : "",
    tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string") : [],
    steps: b.content,
    createdAt: b.created_time,
    editable,
  };
}

function toList(b: Block, editable: boolean): TaskList {
  const f = b.format as Record<string, Json | undefined>;
  const inbox = b.id === inboxId(b.space_id);
  return {
    id: b.id,
    spaceId: b.space_id,
    name: plainText(b.properties.title) || (inbox ? "Inbox" : "Untitled list"),
    icon: typeof f.icon === "string" ? f.icon : inbox ? "inbox" : "list-checks",
    color: typeof f.color === "string" ? f.color : null,
    taskIds: b.content,
    inbox,
    editable,
  };
}

/** The stored field each input field lives in. */
function changesFor(input: TaskInput): FieldChange[] {
  const out: FieldChange[] = [];
  const put = (field: string, value: Json) => out.push({ path: ["properties", field], value });
  if (input.title !== undefined) put("title", richText(input.title.trim()));
  if (input.due !== undefined) {
    if (input.due !== null && !isYmd(input.due)) throw new Error("Pick a day.");
    put("due", input.due);
    // A new day starts the repeat afresh.
    put("anchor", null);
  }
  if (input.time !== undefined) {
    if (input.time !== null && !isHm(input.time)) throw new Error("Pick a time.");
    put("time", input.time);
  }
  if (input.repeat !== undefined) put("repeat", REPEATS.includes(input.repeat) ? input.repeat : "none");
  if (input.until !== undefined) put("until", input.until && isYmd(input.until) ? input.until : null);
  if (input.reminders !== undefined) put("reminders", [...new Set(input.reminders.filter((m) => Number.isFinite(m) && m >= 0).map(Math.round))].sort((a, b) => a - b));
  if (input.priority !== undefined) put("priority", isPriority(input.priority) ? input.priority : 0);
  if (input.notes !== undefined) put("notes", input.notes);
  if (input.tags !== undefined) put("tags", [...new Set(input.tags.map(normalizeTag).filter(Boolean))]);
  if (input.done !== undefined) {
    put("done", input.done);
    put("done_at", input.done ? Date.now() : null);
  }
  return out;
}

const touch = (now = Date.now()): FieldChange => ({ path: ["last_edited_time"], value: now });

export function createTasks(store: LocalStore, workspace: Workspace) {
  const { db, write } = store;

  const roles = async () => new Map((await workspace.listSpaces()).map((s) => [s.space.id, s.role]));

  async function editableSpace(spaceId: string) {
    if (!canEdit((await roles()).get(spaceId))) throw new Error("You can only view this workspace.");
  }

  const newRecord = (spaceId: string, type: "task" | "task_list", parentId: string, parentTable: "space" | "block", properties: Record<string, Json>, format: Record<string, Json> = {}): FieldChange[] => {
    const now = Date.now();
    const fields: Record<string, Json> = {
      space_id: spaceId,
      type,
      properties,
      content: [],
      format,
      parent_id: parentId,
      parent_table: parentTable,
      collection_id: null,
      alive: true,
      created_time: now,
      last_edited_time: now,
    };
    return Object.entries(fields).map(([field, value]) => ({ path: [field], value }));
  };

  /** Every list and task the person can open, in one read. */
  async function load() {
    const r = await roles();
    const rows = await db
      .select()
      .from(block)
      .where(and(inArray(block.type, ["task", "task_list"]), eq(block.alive, true)));
    const byId = new Map(rows.map((b) => [b.id, b]));
    const lists: TaskList[] = [];
    const tasks: Task[] = [];
    for (const b of rows) {
      const role = r.get(b.space_id);
      if (!role || b.type !== "task_list") continue;
      const list = toList(b, canEdit(role));
      lists.push(list);
      // Tasks in the list's order; steps follow their task.
      const walk = (ids: string[], parentId: string | null, seen: Set<string>) => {
        for (const id of ids) {
          const t = byId.get(id);
          if (!t || t.type !== "task" || seen.has(id) || t.parent_id !== (parentId ?? list.id)) continue;
          seen.add(id);
          tasks.push({ ...toTask(t, list.id, list.editable!), parentId });
          walk(t.content, id, seen);
        }
      };
      walk(b.content, null, new Set());
    }
    const order = (l: TaskList) => (l.inbox ? 0 : 1);
    lists.sort((a, b) => order(a) - order(b) || (byId.get(a.id)!.created_time - byId.get(b.id)!.created_time));
    return { lists, tasks };
  }

  /** The workspace's Inbox list, made if it isn't there yet. */
  async function ensureInbox(spaceId: string): Promise<string> {
    const id = inboxId(spaceId);
    const existing = await workspace.getBlock(id);
    if (existing?.alive) return id;
    await editableSpace(spaceId);
    await write([
      {
        table: "block",
        id,
        changes: existing
          ? [{ path: ["alive"], value: true }, touch()]
          : newRecord(spaceId, "task_list", spaceId, "space", { title: richText("Inbox") }, { icon: "inbox" }),
      },
    ]);
    return id;
  }

  async function createTask(listOrTaskId: string, input: TaskInput & { title: string }, index?: number): Promise<string> {
    const parent = await workspace.getBlock(listOrTaskId);
    if (!parent || !parent.alive || (parent.type !== "task_list" && parent.type !== "task")) throw new Error("That list is gone.");
    await editableSpace(parent.space_id);
    const id = uuidv7();
    // One write shares one clock, so the fields go inside the whole properties object.
    const record: Record<string, Json> = { properties: {} };
    const base: TaskInput = { done: false, due: null, time: null, repeat: "none", until: null, reminders: [], priority: 0, notes: "", tags: [] };
    for (const { path, value } of changesFor({ ...base, ...input })) setPath(record, path, value);
    const content = [...parent.content];
    content.splice(index ?? content.length, 0, id);
    await write([
      { table: "block", id, changes: newRecord(parent.space_id, "task", parent.id, "block", record.properties as Record<string, Json>) },
      { table: "block", id: parent.id, changes: [{ path: ["content"], value: content }, touch()] },
    ]);
    return id;
  }

  async function getTask(id: string): Promise<Task | undefined> {
    return (await load()).tasks.find((t) => t.id === id);
  }

  return {
    /** Every list (Inbox first) and every task, steps right after their task. */
    load,
    ensureInbox,
    getTask,

    /** Adds a task to a list, or a step to a task. `index`: where in the order (default: the end). */
    createTask,

    /** Reads "Call mum fri 5pm !2 #home" and adds it (to the workspace's Inbox when no list is given). */
    async quickAdd(spaceId: string, text: string, listId?: string): Promise<string> {
      const q = parseQuickAdd(text);
      const title = q.title || text.trim();
      if (!title) throw new Error("Write what needs doing.");
      const reminders = q.time ? [0] : [];
      return createTask(listId ?? (await ensureInbox(spaceId)), { title, due: q.due, time: q.time, repeat: q.repeat, priority: q.priority, tags: q.tags, reminders });
    },

    async updateTask(id: string, input: TaskInput) {
      const changes = changesFor(input);
      if (changes.length) await write([{ table: "block", id, changes: [...changes, touch()] }]);
    },

    /** Ticks a task (a repeating one moves to its next day), or unticks it. */
    async toggleTask(id: string) {
      const t = await getTask(id);
      if (!t) return;
      if (t.done) return void (await write([{ table: "block", id, changes: [...changesFor({ done: false }), touch()] }]));
      const c = completion(t);
      const changes: FieldChange[] = [
        { path: ["properties", "done"], value: c.done },
        { path: ["properties", "done_at"], value: c.doneAt },
      ];
      if (c.due) changes.push({ path: ["properties", "due"], value: c.due }, { path: ["properties", "anchor"], value: c.anchor ?? null });
      await write([{ table: "block", id, changes: [...changes, touch()] }]);
      return c;
    },

    deleteTask: (id: string) => write([{ table: "block", id, changes: [{ path: ["alive"], value: false }, touch()] }]),

    /**
     * Moves a task into a list or under a task, at `index` (default: the end). Within the same
     * parent it's a reorder.
     */
    async moveTask(id: string, to: string, index?: number) {
      const t = await workspace.getBlock(id);
      const target = await workspace.getBlock(to);
      if (!t || !target) return;
      if (target.space_id !== t.space_id) throw new Error("Tasks can only move within their workspace.");
      for (let cur: Block | undefined = target; cur && cur.type === "task"; cur = await workspace.getBlock(cur.parent_id))
        if (cur.id === id) throw new Error("A task can't go inside itself.");
      const now = Date.now();
      const writes: RecordWrite[] = [];
      const from = t.parent_id === target.id ? target : await workspace.getBlock(t.parent_id);
      const content = target.content.filter((c) => c !== id);
      content.splice(Math.max(0, Math.min(index ?? content.length, content.length)), 0, id);
      if (from && from.id !== target.id) writes.push({ table: "block", id: from.id, changes: [{ path: ["content"], value: from.content.filter((c) => c !== id) }, touch(now)] });
      writes.push({ table: "block", id: target.id, changes: [{ path: ["content"], value: content }, touch(now)] });
      if (from?.id !== target.id)
        writes.push({ table: "block", id, changes: [{ path: ["parent_id"], value: target.id }, { path: ["parent_table"], value: "block" }, touch(now)] });
      await write(writes);
    },

    async createList(spaceId: string, name: string, icon = "list-checks", color: string | null = null): Promise<string> {
      await editableSpace(spaceId);
      const id = uuidv7();
      await write([{ table: "block", id, changes: newRecord(spaceId, "task_list", spaceId, "space", { title: richText(name.trim() || "New list") }, { icon, color }) }]);
      return id;
    },

    async updateList(id: string, input: { name?: string; icon?: string; color?: string | null }) {
      const changes: FieldChange[] = [];
      if (input.name !== undefined) changes.push({ path: ["properties", "title"], value: richText(input.name.trim()) });
      if (input.icon !== undefined) changes.push({ path: ["format", "icon"], value: input.icon });
      if (input.color !== undefined) changes.push({ path: ["format", "color"], value: input.color });
      if (changes.length) await write([{ table: "block", id, changes: [...changes, touch()] }]);
    },

    /** Deletes a list with its tasks (the Inbox can't go). */
    async deleteList(id: string) {
      const list = await workspace.getBlock(id);
      if (!list || list.id === inboxId(list.space_id)) return;
      await write([{ table: "block", id, changes: [{ path: ["alive"], value: false }, touch()] }]);
    },

    /** Unticked to-dos in pages, newest pages first (read-only here; tick them in the page). */
    async fromNotes(limit = 200): Promise<NoteTodo[]> {
      const r = await roles();
      const todos = await db
        .select()
        .from(block)
        .where(and(eq(block.type, "to_do"), eq(block.alive, true)));
      const open = todos.filter((b) => b.properties.checked !== true && r.has(b.space_id) && plainText(b.properties.title).trim());
      const pageOf = new Map<string, Block | undefined>();
      const out: NoteTodo[] = [];
      for (const b of open.sort((a, c) => c.last_edited_time - a.last_edited_time)) {
        if (out.length >= limit) break;
        // Up to the page it's written in.
        let cur: Block | undefined = b;
        const seen = new Set<string>();
        while (cur && cur.type !== "page" && cur.parent_table === "block" && !seen.has(cur.id)) {
          seen.add(cur.id);
          const pid: string = cur.parent_id;
          if (!pageOf.has(pid)) pageOf.set(pid, await workspace.getBlock(pid));
          cur = pageOf.get(pid);
        }
        if (!cur || cur.type !== "page" || !cur.alive) continue;
        out.push({ id: b.id, pageId: cur.id, pageTitle: plainText(cur.properties.title) || "Untitled", title: plainText(b.properties.title), spaceId: b.space_id });
      }
      return out;
    },

    /** Ticks a to-do inside a page. */
    checkNoteTodo: (id: string, checked = true) => write([{ table: "block", id, changes: [{ path: ["properties", "checked"], value: checked }, touch()] }]),
  };
}

export type TasksApi = ReturnType<typeof createTasks>;

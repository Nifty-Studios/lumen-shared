// The note tools an assistant gets: list, read, search, create, write, rename, group, move and
// trash pages; tasks (list, add, tick); and writing projects (outline, synopses, statuses,
// snapshots). The server's AI connection (MCP) and the desktop Claude panel both run these
// against a Lumen client, so an assistant's edits are ordinary ops like any other.

import { pageToMarkdown } from "../export/markdown";
import { today as todayYmd } from "../calendar";
import { BUCKET_LABEL, bucketOf, compareTasks, type Task } from "../tasks";
import type { DocDetails } from "../writing";
import type { BinderNode } from "./writing";
import type { Lumen } from "./index";
import { isGroup, pageTitle, type PageNode } from "./workspace";

export interface NoteTool {
  name: string;
  description: string;
  /** JSON Schema for the tool's arguments. */
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: readonly string[] };
  /** Changes notes (the caller may want to sync afterwards). */
  writes: boolean;
}

export const NOTE_TOOLS: readonly NoteTool[] = [
  {
    name: "list_pages",
    description: "Lists every page the person can see, as an indented outline with ids: their workspaces (groups marked [group]) and pages shared with them.",
    inputSchema: { type: "object", properties: {} },
    writes: false,
  },
  {
    name: "read_page",
    description: "Reads a page as Markdown, with the titles and ids of the pages inside it.",
    inputSchema: { type: "object", properties: { page_id: { type: "string" } }, required: ["page_id"] },
    writes: false,
  },
  {
    name: "search",
    description: "Full-text search over every page. Returns matching pages with a snippet.",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    writes: false,
  },
  {
    name: "create_page",
    description: "Creates a page, optionally inside another page or a group (parent_id), with Markdown content.",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string" }, markdown: { type: "string" }, parent_id: { type: "string", description: "A page or group id; omit for the top level." } },
      required: ["title"],
    },
    writes: true,
  },
  {
    name: "write_page",
    description: "Adds Markdown to the end of a page (mode \"append\", the default) or replaces its text (mode \"replace\"; pages inside it are kept).",
    inputSchema: {
      type: "object",
      properties: { page_id: { type: "string" }, markdown: { type: "string" }, mode: { type: "string", enum: ["append", "replace"] } },
      required: ["page_id", "markdown"],
    },
    writes: true,
  },
  {
    name: "rename_page",
    description: "Changes a page's or group's title.",
    inputSchema: { type: "object", properties: { page_id: { type: "string" }, title: { type: "string" } }, required: ["page_id", "title"] },
    writes: true,
  },
  {
    name: "create_group",
    description: "Creates a group: a sidebar section that holds pages (for sorting). Returns its id.",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    writes: true,
  },
  {
    name: "move_page",
    description: "Moves a page into another page or a group (to_id), or to the top level (to_id null). Use it to sort and organise.",
    inputSchema: { type: "object", properties: { page_id: { type: "string" }, to_id: { type: ["string", "null"] } }, required: ["page_id", "to_id"] },
    writes: true,
  },
  {
    name: "trash_page",
    description: "Moves a page to the trash (it can be restored from the app).",
    inputSchema: { type: "object", properties: { page_id: { type: "string" } }, required: ["page_id"] },
    writes: true,
  },
  // ---- tasks ----
  {
    name: "list_tasks",
    description: "Lists tasks with ids: what's overdue, due today and coming up, and the rest by list. Pass include_done to see finished ones too.",
    inputSchema: { type: "object", properties: { include_done: { type: "boolean" } } },
    writes: false,
  },
  {
    name: "add_task",
    description:
      'Adds a task. Write it as a person would: "Call mum fri 5pm !2 #family" sets the day, time, priority (!1-!3) and tags; "every week" repeats. Goes to the Inbox unless list_id is given.',
    inputSchema: { type: "object", properties: { text: { type: "string" }, list_id: { type: "string" }, notes: { type: "string" } }, required: ["text"] },
    writes: true,
  },
  {
    name: "complete_task",
    description: "Ticks a task off (a repeating one moves to its next day), or unticks a finished one.",
    inputSchema: { type: "object", properties: { task_id: { type: "string" } }, required: ["task_id"] },
    writes: true,
  },
  // ---- writing ----
  {
    name: "list_projects",
    description: "Lists writing projects (novels, scripts, theses, articles) with ids, kind and word count.",
    inputSchema: { type: "object", properties: {} },
    writes: false,
  },
  {
    name: "read_outline",
    description:
      "A project's binder as an outline: every folder and document with its id, words, label, status and synopsis, plus the project's goals. Use it to understand the structure before reading documents (read_page reads one).",
    inputSchema: { type: "object", properties: { project_id: { type: "string" } }, required: ["project_id"] },
    writes: false,
  },
  {
    name: "set_document_details",
    description: "Changes a writing document's synopsis, status (by name), label (by name), keywords or notes. Only the fields given change.",
    inputSchema: {
      type: "object",
      properties: {
        document_id: { type: "string" },
        synopsis: { type: "string" },
        status: { type: "string" },
        label: { type: "string" },
        keywords: { type: "array", items: { type: "string" } },
        notes: { type: "string" },
      },
      required: ["document_id"],
    },
    writes: true,
  },
  {
    name: "add_document",
    description: "Adds a document (or folder) to a project's binder inside folder_id, with optional Markdown text and synopsis.",
    inputSchema: {
      type: "object",
      properties: { folder_id: { type: "string" }, title: { type: "string" }, markdown: { type: "string" }, synopsis: { type: "string" }, folder: { type: "boolean" } },
      required: ["folder_id", "title"],
    },
    writes: true,
  },
  {
    name: "take_snapshot",
    description: "Saves a snapshot of a writing document before changing it, so the writer can compare or go back. Do this before rewriting someone's text.",
    inputSchema: { type: "object", properties: { document_id: { type: "string" }, name: { type: "string" } }, required: ["document_id"] },
    writes: true,
  },
];

type Args = Record<string, unknown>;
const str = (args: Args, key: string) => {
  const v = args[key];
  if (typeof v !== "string" || !v) throw new Error(`"${key}" is required.`);
  return v;
};

const outline = (nodes: PageNode[], depth = 0): string[] =>
  nodes.flatMap((n) => [`${"  ".repeat(depth)}- ${pageTitle(n.page)}${isGroup(n.page) ? " [group]" : ""} (id: ${n.page.id})`, ...outline(n.children, depth + 1)]);

/** Runs one note tool and returns its text result. Throws with a readable message on bad input. */
export async function runNoteTool(lumen: Lumen, name: string, args: Args): Promise<string> {
  const space = await lumen.getSpace();
  switch (name) {
    case "list_pages": {
      const lines: string[] = [];
      for (const s of await lumen.listSpaces()) lines.push(`Workspace "${s.space.name}" (${s.role})`, ...outline(await lumen.pageTree(s.space), 1));
      const shared = await lumen.sharedPages();
      if (shared.length) lines.push("Shared with them", ...shared.map((p) => `  - ${pageTitle(p.page)} (id: ${p.page.id}, ${p.role})`));
      return lines.join("\n") || "No pages yet.";
    }
    case "read_page": {
      const page = await lumen.getBlock(str(args, "page_id"));
      if (!page?.alive) throw new Error("No such page.");
      const children = await lumen.childPages(page.id);
      const md = pageToMarkdown(page, await lumen.loadPageBlocks(page.id));
      const inside = children.length ? `\n\nPages inside:\n${children.map((c) => `- ${pageTitle(c)} (id: ${c.id})`).join("\n")}` : "";
      return md + inside;
    }
    case "search": {
      const hits = await lumen.search(str(args, "query"));
      if (!hits.length) return "Nothing found.";
      const lines = await Promise.all(hits.map(async (h) => `- ${pageTitle((await lumen.getBlock(h.pageId))!)} (id: ${h.pageId}): ${h.snippet.slice(0, 200)}`));
      return lines.join("\n");
    }
    case "create_page": {
      if (!space) throw new Error("No workspace to create pages in.");
      const parent = typeof args.parent_id === "string" && args.parent_id ? args.parent_id : null;
      const target = parent ? await lumen.getBlock(parent) : undefined;
      const id = await lumen.createPage(target ? ({ id: target.space_id } as never) : space, parent);
      await lumen.renamePage(id, str(args, "title"));
      if (typeof args.markdown === "string" && args.markdown.trim()) await lumen.writeMarkdown(id, args.markdown);
      return `Created "${args.title}" (id: ${id}).`;
    }
    case "write_page": {
      const mode = args.mode === "replace" ? "replace" : "append";
      await lumen.writeMarkdown(str(args, "page_id"), str(args, "markdown"), mode);
      return mode === "replace" ? "Replaced the page's text." : "Added to the page.";
    }
    case "rename_page":
      await lumen.renamePage(str(args, "page_id"), str(args, "title"));
      return "Renamed.";
    case "create_group": {
      if (!space) throw new Error("No workspace to create groups in.");
      const id = await lumen.createGroup(space, str(args, "name"));
      return `Created group "${args.name}" (id: ${id}).`;
    }
    case "move_page": {
      const to = typeof args.to_id === "string" && args.to_id ? args.to_id : null;
      await lumen.movePage(str(args, "page_id"), to);
      return "Moved.";
    }
    case "trash_page":
      await lumen.setPageAlive(str(args, "page_id"), false);
      return "Moved to the trash.";

    case "list_tasks": {
      const { lists, tasks } = await lumen.tasks.load();
      const today = todayYmd();
      const listName = new Map(lists.map((l) => [l.id, l.name]));
      const shown = tasks.filter((t) => args.include_done === true || !t.done).sort((a, b) => compareTasks(a, b));
      if (!shown.length) return "No tasks.";
      const line = (t: Task) =>
        `${"  ".repeat(t.parentId ? 1 : 0)}- [${t.done ? "x" : " "}] ${t.title} (id: ${t.id}; ${listName.get(t.listId) ?? "list"}` +
        `${t.due ? `; ${t.due}${t.time ? ` ${t.time}` : ""}` : ""}${t.repeat !== "none" ? `; ${t.repeat}` : ""}${t.priority ? `; priority ${t.priority}` : ""}${t.tags.length ? `; #${t.tags.join(" #")}` : ""})`;
      const groups = new Map<string, Task[]>();
      for (const t of shown) {
        const b = BUCKET_LABEL[bucketOf(t, today)];
        groups.set(b, [...(groups.get(b) ?? []), t]);
      }
      return [...groups].map(([b, ts]) => `${b}\n${ts.map(line).join("\n")}`).join("\n\n");
    }
    case "add_task": {
      if (!space) throw new Error("No workspace to add tasks to.");
      const id = await lumen.tasks.quickAdd(space.id, str(args, "text"), typeof args.list_id === "string" && args.list_id ? args.list_id : undefined);
      if (typeof args.notes === "string" && args.notes) await lumen.tasks.updateTask(id, { notes: args.notes });
      const t = await lumen.tasks.getTask(id);
      return `Added "${t?.title}"${t?.due ? ` for ${t.due}${t.time ? ` ${t.time}` : ""}` : ""} (id: ${id}).`;
    }
    case "complete_task": {
      const t = await lumen.tasks.getTask(str(args, "task_id"));
      if (!t) throw new Error("No such task.");
      const c = await lumen.tasks.toggleTask(t.id);
      return t.done ? "Unticked." : c?.due ? `Done; it comes back on ${c.due}.` : "Done.";
    }

    case "list_projects": {
      const projects = await lumen.writing.projects();
      if (!projects.length) return "No writing projects yet.";
      const lines = await Promise.all(projects.map(async (p) => `- ${p.title} (id: ${p.id}; ${p.meta.kind}; ${((await lumen.writing.progress(p.id))?.total ?? 0).toLocaleString("en-US")} words)`));
      return lines.join("\n");
    }
    case "read_outline": {
      const b = await lumen.writing.binder(str(args, "project_id"));
      if (!b) throw new Error("No such project.");
      const { labels, statuses } = b.project.meta;
      const walk = (n: BinderNode, depth: number): string[] => {
        const d = n.details;
        const bits = [
          `id: ${n.id}`,
          n.folder ? `${n.totalWords} words in all` : `${n.words} words`,
          d.label ? `label: ${labels.find((l) => l.id === d.label)?.name ?? d.label}` : "",
          d.status ? `status: ${statuses.find((s) => s.id === d.status)?.name ?? d.status}` : "",
          d.include ? "" : "left out of the manuscript",
        ].filter(Boolean);
        const head = `${"  ".repeat(depth)}- ${n.folder ? "[folder] " : ""}${n.title} (${bits.join("; ")})`;
        const syn = d.synopsis ? [`${"  ".repeat(depth + 1)}synopsis: ${d.synopsis}`] : [];
        return [head, ...syn, ...n.children.flatMap((c) => walk(c, depth + 1))];
      };
      const t = b.project.target;
      const lines = [
        `${b.project.title} (${b.project.meta.kind}; ${b.draftWords} words in the draft${t.words ? ` of ${t.words}` : ""}${t.deadline ? `; deadline ${t.deadline}` : ""})`,
        `Labels: ${labels.map((l) => l.name).join(", ") || "none"}. Statuses: ${statuses.map((s) => s.name).join(", ") || "none"}.`,
      ];
      for (const r of ["draft", "research", "notes"] as const) if (b.roots[r]) lines.push("", ...walk(b.roots[r]!, 0));
      return lines.join("\n");
    }
    case "set_document_details": {
      const id = str(args, "document_id");
      const project = await lumen.writing.projectOf(id);
      if (!project) throw new Error("That isn't in a writing project.");
      const change: Partial<DocDetails> = {};
      if (typeof args.synopsis === "string") change.synopsis = args.synopsis;
      if (typeof args.notes === "string") change.notes = args.notes;
      if (Array.isArray(args.keywords)) change.keywords = args.keywords.filter((k): k is string => typeof k === "string");
      const byName = <T extends { id: string; name: string }>(list: T[], name: unknown, what: string) => {
        if (typeof name !== "string") return undefined;
        if (!name) return null;
        const hit = list.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (!hit) throw new Error(`No ${what} called "${name}". The project has: ${list.map((x) => x.name).join(", ")}.`);
        return hit.id;
      };
      const status = byName(project.meta.statuses, args.status, "status");
      const label = byName(project.meta.labels, args.label, "label");
      if (status !== undefined) change.status = status;
      if (label !== undefined) change.label = label;
      await lumen.writing.setDetails(id, change);
      return "Updated.";
    }
    case "add_document": {
      const id = await lumen.writing.addDocument(str(args, "folder_id"), { title: str(args, "title"), folder: args.folder === true });
      if (typeof args.markdown === "string" && args.markdown.trim()) await lumen.writeMarkdown(id, args.markdown);
      if (typeof args.synopsis === "string" && args.synopsis) await lumen.writing.setDetails(id, { synopsis: args.synopsis });
      return `Added "${args.title}" (id: ${id}).`;
    }
    case "take_snapshot": {
      const id = await lumen.writing.takeSnapshot(str(args, "document_id"), typeof args.name === "string" ? args.name : "Before the assistant's changes");
      return `Snapshot saved (id: ${id}).`;
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

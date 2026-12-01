// Writing projects (Lumen 2.0's studio, in the spirit of Scrivener). Pure functions: no database.
//
// A project is a page with `format.project`. Its child pages are the binder: three roots
// (Draft = the manuscript, Research, Notes), each holding folders (pages with
// `format.folder`) and documents (plain pages). Each document's details live in
// `properties.writing` (synopsis, notes, label, status, keywords, include, target), one path
// per field, so a synopsis changed on the phone and a status changed on desktop both survive.
// Words written per day are kept per device in `format.history[day][deviceId]` on the project,
// so devices never overwrite each other's counts.

import { addDays, parseYmd, today as todayYmd } from "../calendar";
import type { Json } from "../model";

export type ProjectKind = "novel" | "nonfiction" | "screenplay" | "article";
export type BinderRoot = "draft" | "research" | "notes";

export interface Label {
  id: string;
  name: string;
  /** An icon color token (icons/index.ts). */
  color: string;
}
export interface Status {
  id: string;
  name: string;
}

export interface ProjectTarget {
  /** Words for the whole draft, or 0 for none. */
  words: number;
  /** YYYY-MM-DD, or null. */
  deadline: string | null;
  /** Words per writing session (a day), or 0 to work it out from the deadline. */
  session: number;
  /** Weekdays (0 = Sunday) with no writing, for the deadline maths. */
  restDays: number[];
}

export interface ProjectMeta {
  kind: ProjectKind;
  labels: Label[];
  statuses: Status[];
}

export interface DocDetails {
  synopsis: string;
  notes: string;
  label: string | null;
  status: string | null;
  keywords: string[];
  /** Goes into the compiled manuscript. */
  include: boolean;
  /** Words for this document, or 0 for none. */
  target: number;
}

export const DEFAULT_DETAILS: DocDetails = { synopsis: "", notes: "", label: null, status: null, keywords: [], include: true, target: 0 };
export const DEFAULT_TARGET: ProjectTarget = { words: 0, deadline: null, session: 0, restDays: [] };

export const KINDS: { id: ProjectKind; name: string; icon: string; blurb: string }[] = [
  { id: "novel", name: "Novel", icon: "book-open", blurb: "Parts, chapters and scenes, with character and place sheets." },
  { id: "nonfiction", name: "Non-fiction or thesis", icon: "graduation-cap", blurb: "Chapters and sections, sources, citations and footnotes." },
  { id: "screenplay", name: "Screenplay", icon: "clapperboard", blurb: "Acts and scenes in script format, with character sheets." },
  { id: "article", name: "Blog and articles", icon: "newspaper", blurb: "Short pieces that move from idea to published." },
];

export const LABEL_COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "brown", "gray"];

// ---- reading stored records -------------------------------------------------------------------

const str = (v: Json | undefined, fallback = "") => (typeof v === "string" ? v : fallback);
const num = (v: Json | undefined) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const obj = (v: Json | undefined): Record<string, Json | undefined> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Json>) : {});

export function readProject(format: Record<string, Json | undefined>): ProjectMeta | undefined {
  const p = format.project;
  if (!p || typeof p !== "object" || Array.isArray(p)) return undefined;
  const o = p as Record<string, Json>;
  const kind = KINDS.some((k) => k.id === o.kind) ? (o.kind as ProjectKind) : "novel";
  const labels = Array.isArray(o.labels)
    ? o.labels.flatMap((l) => {
        const x = obj(l);
        return typeof x.id === "string" ? [{ id: x.id, name: str(x.name, "Label"), color: str(x.color, "gray") }] : [];
      })
    : [];
  const statuses = Array.isArray(o.statuses)
    ? o.statuses.flatMap((s) => {
        const x = obj(s);
        return typeof x.id === "string" ? [{ id: x.id, name: str(x.name, "Status") }] : [];
      })
    : [];
  return { kind, labels, statuses };
}

export function readTarget(properties: Record<string, Json | undefined>): ProjectTarget {
  const t = obj(properties.target);
  const deadline = typeof t.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.deadline) ? t.deadline : null;
  const restDays = Array.isArray(t.rest_days) ? t.rest_days.filter((d): d is number => typeof d === "number" && d >= 0 && d <= 6) : [];
  return { words: num(t.words), deadline, session: num(t.session), restDays };
}

export function readDetails(properties: Record<string, Json | undefined>): DocDetails {
  const w = obj(properties.writing);
  return {
    synopsis: str(w.synopsis),
    notes: str(w.notes),
    label: typeof w.label === "string" ? w.label : null,
    status: typeof w.status === "string" ? w.status : null,
    keywords: Array.isArray(w.keywords) ? w.keywords.filter((k): k is string => typeof k === "string") : [],
    include: w.include !== false,
    target: num(w.target),
  };
}

/** Stored field names for DocDetails (snake_case like every other column). */
export const DETAIL_FIELDS: Record<keyof DocDetails, string> = {
  synopsis: "synopsis",
  notes: "notes",
  label: "label",
  status: "status",
  keywords: "keywords",
  include: "include",
  target: "target",
};

// ---- counting ---------------------------------------------------------------------------------

// Scripts written without spaces between words: each character counts as a word, as word
// processors do.
const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/gu;

/** Words in a piece of text ("don't", "e-mail" and "3.5" are one word each). */
export function countWords(text: string): number {
  let n = 0;
  const cjk = text.match(CJK);
  if (cjk) {
    n += cjk.length;
    text = text.replace(CJK, " ");
  }
  for (const token of text.split(/[\s—–]+/)) if (/[\p{L}\p{N}]/u.test(token)) n++;
  return n;
}

export interface TextStats {
  words: number;
  characters: number;
  /** Minutes at 230 words a minute, rounded up. */
  readingMinutes: number;
}

export function textStats(text: string): TextStats {
  const words = countWords(text);
  return { words, characters: [...text.replace(/\s/g, "")].length, readingMinutes: words ? Math.max(1, Math.ceil(words / 230)) : 0 };
}

// ---- history, streaks and goals -----------------------------------------------------------------

/** `format.history` as stored: {day: {deviceId: words}}. */
export type History = Record<string, Record<string, number>>;

export function readHistory(format: Record<string, Json | undefined>): History {
  const h = obj(format.history);
  const out: History = {};
  for (const [day, byDevice] of Object.entries(h)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const d: Record<string, number> = {};
    for (const [device, n] of Object.entries(obj(byDevice))) d[device] = num(n);
    out[day] = d;
  }
  return out;
}

/** Words written per day (every device added up). */
export function dailyWords(history: History): Map<string, number> {
  const out = new Map<string, number>();
  for (const [day, byDevice] of Object.entries(history)) out.set(day, Object.values(byDevice).reduce((a, b) => a + b, 0));
  return out;
}

/** Days in a row with any words, ending today (or yesterday, if today has none yet). */
export function streak(days: Map<string, number>, today = todayYmd()): number {
  let d = (days.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((days.get(d) ?? 0) > 0) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Writing days from `from` to `to` (inclusive), leaving out rest days. */
export function writingDays(from: string, to: string, restDays: number[] = []): number {
  let n = 0;
  for (let d = from, i = 0; d <= to && i < 3700; d = addDays(d, 1), i++) if (!restDays.includes(parseYmd(d).getDay())) n++;
  return n;
}

export interface GoalProgress {
  /** Words in the draft now. */
  total: number;
  /** 0..1 of the draft target (0 with no target). */
  done: number;
  /** Words to write today to stay on track: the session target, or what the deadline needs. */
  todayTarget: number;
  /** Written today (all devices). */
  today: number;
  /** Writing days left until the deadline, today included. */
  daysLeft: number | null;
  /** Days with words in a row. */
  streak: number;
}

/**
 * Where the project stands against its goals. The deadline's daily need spreads what's left over
 * the writing days that remain, counting today's words as already written.
 */
export function goalProgress(total: number, target: ProjectTarget, days: Map<string, number>, today = todayYmd()): GoalProgress {
  const written = days.get(today) ?? 0;
  let todayTarget = target.session;
  let daysLeft: number | null = null;
  if (target.deadline && target.words) {
    daysLeft = target.deadline >= today ? writingDays(today, target.deadline, target.restDays) : 0;
    if (!target.session) {
      const remainingAtDayStart = Math.max(0, target.words - (total - written));
      todayTarget = daysLeft > 0 ? Math.ceil(remainingAtDayStart / daysLeft) : remainingAtDayStart;
    }
  }
  return {
    total,
    done: target.words ? Math.min(1, total / target.words) : 0,
    todayTarget,
    today: written,
    daysLeft,
    streak: streak(days, today),
  };
}

// ---- templates ---------------------------------------------------------------------------------

/** A binder node to create: a folder (with children) or a document (with starter text). */
export interface TemplateNode {
  title: string;
  folder?: boolean;
  icon?: string;
  /** Starter text, as Markdown. */
  text?: string;
  synopsis?: string;
  include?: boolean;
  children?: TemplateNode[];
}

export interface ProjectTemplate {
  labels: Label[];
  statuses: Status[];
  draft: TemplateNode[];
  research: TemplateNode[];
  notes: TemplateNode[];
}

const STATUSES_DRAFT: Status[] = [
  { id: "todo", name: "To do" },
  { id: "first", name: "First draft" },
  { id: "revised", name: "Revised" },
  { id: "final", name: "Final" },
  { id: "done", name: "Done" },
];

const CHARACTER = `## Role in the story

## Wants

## Fears

## Look and voice

## Backstory
`;
const PLACE = `## What it looks like

## Sounds and smells

## Who is found here
`;

export const TEMPLATES: Record<ProjectKind, ProjectTemplate> = {
  novel: {
    labels: [
      { id: "pov-1", name: "Main POV", color: "blue" },
      { id: "pov-2", name: "Second POV", color: "pink" },
      { id: "subplot", name: "Subplot", color: "green" },
    ],
    statuses: STATUSES_DRAFT,
    draft: [
      {
        title: "Part One",
        folder: true,
        children: [
          { title: "Chapter 1", folder: true, children: [{ title: "Opening scene", synopsis: "Where we meet the hero, and what's wrong with their world." }] },
        ],
      },
    ],
    research: [{ title: "Ideas and inspiration", text: "Paste links, images and notes here." }],
    notes: [
      { title: "Characters", folder: true, icon: "users", children: [{ title: "Main character", text: CHARACTER, include: false }] },
      { title: "Places", folder: true, icon: "map-pin", children: [{ title: "First place", text: PLACE, include: false }] },
      { title: "Outline", icon: "list-tree", text: "## Beginning\n\n## Middle\n\n## End\n" },
    ],
  },
  nonfiction: {
    labels: [
      { id: "argument", name: "Argument", color: "blue" },
      { id: "evidence", name: "Evidence", color: "green" },
      { id: "example", name: "Example", color: "orange" },
    ],
    statuses: [
      { id: "outline", name: "Outline" },
      { id: "first", name: "First draft" },
      { id: "cited", name: "Sources checked" },
      { id: "revised", name: "Revised" },
      { id: "done", name: "Done" },
    ],
    draft: [
      { title: "Front matter", folder: true, children: [{ title: "Abstract" }, { title: "Acknowledgements" }] },
      { title: "Introduction", folder: true, children: [{ title: "Background" }, { title: "The question" }] },
      { title: "Chapter 1", folder: true, children: [{ title: "Section 1.1" }] },
      { title: "Conclusion", folder: true, children: [{ title: "Summary" }] },
    ],
    research: [{ title: "Sources", folder: true, icon: "library", children: [] }, { title: "Reading notes", text: "" }],
    notes: [{ title: "Outline", icon: "list-tree", text: "## Question\n\n## Approach\n\n## Findings\n" }],
  },
  screenplay: {
    labels: [
      { id: "a-story", name: "A story", color: "blue" },
      { id: "b-story", name: "B story", color: "purple" },
      { id: "action", name: "Action", color: "red" },
    ],
    statuses: STATUSES_DRAFT,
    draft: [
      { title: "Act One", folder: true, children: [{ title: "Opening image", synopsis: "The first thing we see." }] },
      { title: "Act Two", folder: true, children: [] },
      { title: "Act Three", folder: true, children: [] },
    ],
    research: [{ title: "References", text: "" }],
    notes: [
      { title: "Characters", folder: true, icon: "users", children: [{ title: "Protagonist", text: CHARACTER, include: false }] },
      { title: "Locations", folder: true, icon: "map-pin", children: [] },
      { title: "Beat sheet", icon: "list-tree", text: "## Setup\n\n## Catalyst\n\n## Midpoint\n\n## All is lost\n\n## Finale\n" },
    ],
  },
  article: {
    labels: [
      { id: "blog", name: "Blog", color: "teal" },
      { id: "newsletter", name: "Newsletter", color: "orange" },
      { id: "guest", name: "Guest post", color: "purple" },
    ],
    statuses: [
      { id: "idea", name: "Idea" },
      { id: "drafting", name: "Drafting" },
      { id: "edit", name: "Editing" },
      { id: "scheduled", name: "Scheduled" },
      { id: "published", name: "Published" },
    ],
    draft: [{ title: "First post", synopsis: "What it's about, in a sentence." }],
    research: [{ title: "Links", text: "" }],
    notes: [{ title: "Ideas", icon: "lightbulb", text: "- " }],
  },
};

export const ROOTS: { id: BinderRoot; title: string; icon: string }[] = [
  { id: "draft", title: "Draft", icon: "book-text" },
  { id: "research", title: "Research", icon: "library" },
  { id: "notes", title: "Notes", icon: "notebook-pen" },
];

// ---- comparing versions -------------------------------------------------------------------------

export type DiffPart = { kind: "same" | "added" | "removed"; text: string };

/**
 * A word-level diff of two texts (for comparing a snapshot with now). Keeps whitespace with
 * the word before it. Falls back to "all removed, all added" past ~4M cells so it never stalls.
 */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.match(/\S+\s*|\s+/g) ?? [];
  const b = after.match(/\S+\s*|\s+/g) ?? [];
  const out: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  // Trim the common start and end first: most edits are small.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  if (start) push("same", a.slice(0, start).join(""));
  const ma = a.slice(start, endA);
  const mb = b.slice(start, endB);
  if (ma.length * mb.length > 4_000_000) {
    if (ma.length) push("removed", ma.join(""));
    if (mb.length) push("added", mb.join(""));
  } else {
    // Longest common subsequence, table from the end.
    const w = mb.length + 1;
    const t = new Uint32Array((ma.length + 1) * w);
    for (let i = ma.length - 1; i >= 0; i--)
      for (let j = mb.length - 1; j >= 0; j--) t[i * w + j] = ma[i] === mb[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
    let i = 0;
    let j = 0;
    while (i < ma.length && j < mb.length) {
      if (ma[i] === mb[j]) {
        push("same", ma[i]!);
        i++;
        j++;
      } else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) push("removed", ma[i++]!);
      else push("added", mb[j++]!);
    }
    while (i < ma.length) push("removed", ma[i++]!);
    while (j < mb.length) push("added", mb[j++]!);
  }
  if (endA < a.length) push("same", a.slice(endA).join(""));
  return out;
}

export * from "./cite";

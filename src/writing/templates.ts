// Project templates: what a new project's binder starts with. Each template is a ready-made
// Draft (the manuscript), Research and Notes; "Blank" starts with the three roots empty so the
// writer sets it up their own way. A template also picks the project's kind, which chooses the
// editor (script lines for screenplays) and the compile preset.

import type { Label, ProjectKind, Status } from "./index";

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

export type TemplateGroup = "blank" | "fiction" | "nonfiction" | "script" | "posts";

/** A template as the "New project" picker shows it. */
export interface ProjectTemplateInfo extends ProjectTemplate {
  id: string;
  name: string;
  icon: string;
  /** The kind a project made from it gets ("blank" lets the writer pick). */
  kind: ProjectKind;
  group: TemplateGroup;
  /** One sentence: what it is and who it suits. */
  blurb: string;
}

// ---- pieces the templates share ------------------------------------------------------------------

const STATUSES_DRAFT: Status[] = [
  { id: "todo", name: "To do" },
  { id: "first", name: "First draft" },
  { id: "revised", name: "Revised" },
  { id: "final", name: "Final" },
  { id: "done", name: "Done" },
];
const STATUSES_ACADEMIC: Status[] = [
  { id: "outline", name: "Outline" },
  { id: "first", name: "First draft" },
  { id: "cited", name: "Sources checked" },
  { id: "revised", name: "Revised" },
  { id: "done", name: "Done" },
];
const STATUSES_POSTS: Status[] = [
  { id: "idea", name: "Idea" },
  { id: "drafting", name: "Drafting" },
  { id: "edit", name: "Editing" },
  { id: "scheduled", name: "Scheduled" },
  { id: "published", name: "Published" },
];

const LABELS_STORY: Label[] = [
  { id: "pov-1", name: "Main POV", color: "blue" },
  { id: "pov-2", name: "Second POV", color: "pink" },
  { id: "subplot", name: "Subplot", color: "green" },
];
const LABELS_ARGUMENT: Label[] = [
  { id: "argument", name: "Argument", color: "blue" },
  { id: "evidence", name: "Evidence", color: "green" },
  { id: "example", name: "Example", color: "orange" },
];
const LABELS_SCRIPT: Label[] = [
  { id: "a-story", name: "A story", color: "blue" },
  { id: "b-story", name: "B story", color: "purple" },
  { id: "action", name: "Action", color: "red" },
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
const PERSON = `## Who they are to you

## How you met

## What you remember most
`;

const characters = (first = "Main character"): TemplateNode => ({ title: "Characters", folder: true, icon: "users", children: [{ title: first, text: CHARACTER, include: false }] });
const places = (): TemplateNode => ({ title: "Places", folder: true, icon: "map-pin", children: [{ title: "First place", text: PLACE, include: false }] });
const sources = (): TemplateNode => ({ title: "Sources", folder: true, icon: "library", children: [] });

// ---- the default template for each kind ------------------------------------------------------------
// Used when a project is made from a kind alone (a Fountain import, the AI connection, older apps).

export const TEMPLATES: Record<ProjectKind, ProjectTemplate> = {
  novel: {
    labels: LABELS_STORY,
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
    notes: [characters(), places(), { title: "Outline", icon: "list-tree", text: "## Beginning\n\n## Middle\n\n## End\n" }],
  },
  nonfiction: {
    labels: LABELS_ARGUMENT,
    statuses: STATUSES_ACADEMIC,
    draft: [
      { title: "Front matter", folder: true, children: [{ title: "Abstract" }, { title: "Acknowledgements" }] },
      { title: "Introduction", folder: true, children: [{ title: "Background" }, { title: "The question" }] },
      { title: "Chapter 1", folder: true, children: [{ title: "Section 1.1" }] },
      { title: "Conclusion", folder: true, children: [{ title: "Summary" }] },
    ],
    research: [sources(), { title: "Reading notes", text: "" }],
    notes: [{ title: "Outline", icon: "list-tree", text: "## Question\n\n## Approach\n\n## Findings\n" }],
  },
  screenplay: {
    labels: LABELS_SCRIPT,
    statuses: STATUSES_DRAFT,
    draft: [
      { title: "Act One", folder: true, children: [{ title: "Opening image", synopsis: "The first thing we see." }] },
      { title: "Act Two", folder: true, children: [] },
      { title: "Act Three", folder: true, children: [] },
    ],
    research: [{ title: "References", text: "" }],
    notes: [
      characters("Protagonist"),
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
    statuses: STATUSES_POSTS,
    draft: [{ title: "First post", synopsis: "What it's about, in a sentence." }],
    research: [{ title: "Links", text: "" }],
    notes: [{ title: "Ideas", icon: "lightbulb", text: "- " }],
  },
};

// ---- the picker's catalog ----------------------------------------------------------------------------

export const TEMPLATE_GROUPS: { id: TemplateGroup; name: string; icon: string; blurb: string }[] = [
  { id: "blank", name: "Blank", icon: "file-plus", blurb: "Start empty and set it up your way." },
  { id: "fiction", name: "Fiction", icon: "book-open", blurb: "Novels and short stories." },
  { id: "nonfiction", name: "Non-fiction", icon: "graduation-cap", blurb: "Theses, essays, books and memoir." },
  { id: "script", name: "Scripts", icon: "clapperboard", blurb: "Films and TV, in script format." },
  { id: "posts", name: "Posts", icon: "newspaper", blurb: "Blogs and newsletters." },
];

export const BLANK_TEMPLATE: ProjectTemplateInfo = {
  id: "blank",
  name: "Blank project",
  icon: "file-plus",
  kind: "novel",
  group: "blank",
  blurb: "Draft, Research and Notes, all empty. Add folders and documents as you need them.",
  labels: [],
  statuses: [
    { id: "todo", name: "To do" },
    { id: "first", name: "First draft" },
    { id: "revised", name: "Revised" },
    { id: "done", name: "Done" },
  ],
  draft: [],
  research: [],
  notes: [],
};

export const PROJECT_TEMPLATES: ProjectTemplateInfo[] = [
  BLANK_TEMPLATE,

  // Fiction
  {
    id: "novel-chapters",
    name: "Novel, chapter by chapter",
    icon: "book-text",
    kind: "novel",
    group: "fiction",
    blurb: "One document for each chapter. The simplest way to write a book.",
    labels: LABELS_STORY,
    statuses: STATUSES_DRAFT,
    draft: [
      { title: "Chapter 1", synopsis: "Where we meet the hero, and what's wrong with their world." },
      { title: "Chapter 2" },
      { title: "Chapter 3" },
    ],
    research: [{ title: "Ideas and inspiration", text: "Paste links, images and notes here." }],
    notes: [characters(), { title: "Outline", icon: "list-tree", text: "## Beginning\n\n## Middle\n\n## End\n" }],
  },
  {
    id: "novel",
    name: "Novel in parts and scenes",
    icon: "book-open",
    kind: "novel",
    group: "fiction",
    blurb: "Parts hold chapters and chapters hold scenes. For long books planned in pieces.",
    ...TEMPLATES.novel,
  },
  {
    id: "novel-three-act",
    name: "Three-act novel",
    icon: "layers",
    kind: "novel",
    group: "fiction",
    blurb: "The story's turning points laid out in three acts, ready to fill in.",
    labels: LABELS_STORY,
    statuses: STATUSES_DRAFT,
    draft: [
      {
        title: "Act One",
        folder: true,
        children: [
          { title: "Setup", synopsis: "The hero's everyday life, and what they want." },
          { title: "Inciting incident", synopsis: "Something happens that they can't ignore." },
        ],
      },
      {
        title: "Act Two",
        folder: true,
        children: [
          { title: "Rising action", synopsis: "They try, and it gets harder." },
          { title: "Midpoint", synopsis: "A discovery or a reversal changes the game." },
          { title: "Crisis", synopsis: "Everything seems lost." },
        ],
      },
      {
        title: "Act Three",
        folder: true,
        children: [
          { title: "Climax", synopsis: "The final confrontation." },
          { title: "Resolution", synopsis: "The new normal, and how they've changed." },
        ],
      },
    ],
    research: [{ title: "Ideas and inspiration", text: "Paste links, images and notes here." }],
    notes: [characters(), places()],
  },
  {
    id: "short-story",
    name: "Short story",
    icon: "feather",
    kind: "novel",
    group: "fiction",
    blurb: "A single document to write in, with room for notes on the side.",
    labels: [],
    statuses: STATUSES_DRAFT,
    draft: [{ title: "Story", synopsis: "The whole story, in one or two sentences." }],
    research: [],
    notes: [characters(), { title: "Ideas", icon: "lightbulb", text: "- " }],
  },
  {
    id: "story-collection",
    name: "Story collection",
    icon: "library",
    kind: "novel",
    group: "fiction",
    blurb: "Several stories in one book, each in its own document.",
    labels: [],
    statuses: STATUSES_DRAFT,
    draft: [{ title: "First story" }, { title: "Second story" }, { title: "Third story" }],
    research: [],
    notes: [{ title: "Order and themes", icon: "list-tree", text: "Which story opens, which closes, and what ties them together.\n" }],
  },

  // Non-fiction
  {
    id: "thesis",
    name: "Thesis or dissertation",
    icon: "graduation-cap",
    kind: "nonfiction",
    group: "nonfiction",
    blurb: "Front matter, chapters with numbered sections, sources and citations.",
    ...TEMPLATES.nonfiction,
  },
  {
    id: "essay",
    name: "Essay or paper",
    icon: "file-text",
    kind: "nonfiction",
    group: "nonfiction",
    blurb: "Introduction, body and conclusion, with sources for citations.",
    labels: LABELS_ARGUMENT,
    statuses: STATUSES_ACADEMIC,
    draft: [
      { title: "Introduction", synopsis: "The question, and your answer in a sentence." },
      { title: "Body", synopsis: "Your reasons and evidence, one point at a time." },
      { title: "Conclusion", synopsis: "What it adds up to, and why it matters." },
    ],
    research: [sources(), { title: "Reading notes", text: "" }],
    notes: [{ title: "Outline", icon: "list-tree", text: "## Claim\n\n## Reasons\n\n## Counterpoints\n" }],
  },
  {
    id: "nonfiction-book",
    name: "Non-fiction book",
    icon: "book-a",
    kind: "nonfiction",
    group: "nonfiction",
    blurb: "An introduction, a document for each chapter and a conclusion.",
    labels: LABELS_ARGUMENT,
    statuses: STATUSES_DRAFT,
    draft: [
      { title: "Introduction", synopsis: "Why this book, and what the reader will take from it." },
      { title: "Chapter 1" },
      { title: "Chapter 2" },
      { title: "Chapter 3" },
      { title: "Conclusion" },
    ],
    research: [sources(), { title: "Interviews", folder: true, icon: "message-square-text", children: [] }],
    notes: [{ title: "Outline", icon: "list-tree", text: "## The big idea\n\n## Chapter by chapter\n" }],
  },
  {
    id: "memoir",
    name: "Memoir",
    icon: "notebook-pen",
    kind: "novel",
    group: "nonfiction",
    blurb: "Your story in chapters, with a timeline and notes on the people in it.",
    labels: [],
    statuses: STATUSES_DRAFT,
    draft: [{ title: "Prologue" }, { title: "Chapter 1" }, { title: "Chapter 2" }],
    research: [{ title: "Photos and letters", text: "Old photos, letters and anything that brings it back." }],
    notes: [
      { title: "People", folder: true, icon: "users", children: [{ title: "Someone who matters", text: PERSON, include: false }] },
      { title: "Timeline", icon: "calendar-range", text: "- \n" },
    ],
  },

  // Scripts
  {
    id: "screenplay",
    name: "Feature film",
    icon: "clapperboard",
    kind: "screenplay",
    group: "script",
    blurb: "Three acts of scenes in screenplay format, with a beat sheet.",
    ...TEMPLATES.screenplay,
  },
  {
    id: "tv-episode",
    name: "TV episode",
    icon: "monitor",
    kind: "screenplay",
    group: "script",
    blurb: "A cold open, four acts and a tag, with a series bible.",
    labels: LABELS_SCRIPT,
    statuses: STATUSES_DRAFT,
    draft: [
      { title: "Cold open", synopsis: "Grab them before the titles." },
      { title: "Act One", folder: true, children: [{ title: "First scene" }] },
      { title: "Act Two", folder: true, children: [] },
      { title: "Act Three", folder: true, children: [] },
      { title: "Act Four", folder: true, children: [] },
      { title: "Tag", synopsis: "One last moment after the story ends." },
    ],
    research: [{ title: "References", text: "" }],
    notes: [characters("Lead"), { title: "Series bible", icon: "scroll-text", text: "## The world\n\n## Regulars\n\n## Tone\n" }],
  },
  {
    id: "short-film",
    name: "Short film",
    icon: "film",
    kind: "screenplay",
    group: "script",
    blurb: "A handful of scenes in screenplay format. Nothing more to set up.",
    labels: [],
    statuses: STATUSES_DRAFT,
    draft: [{ title: "Scene 1", synopsis: "The first thing we see." }, { title: "Scene 2" }, { title: "Scene 3" }],
    research: [],
    notes: [characters("Protagonist")],
  },

  // Posts
  {
    id: "blog",
    name: "Blog",
    icon: "newspaper",
    kind: "article",
    group: "posts",
    blurb: "Posts that move from idea to published.",
    ...TEMPLATES.article,
  },
  {
    id: "newsletter",
    name: "Newsletter",
    icon: "mail",
    kind: "article",
    group: "posts",
    blurb: "One document for each issue, and a list of ideas for the next.",
    labels: [],
    statuses: STATUSES_POSTS,
    draft: [{ title: "Issue 1", synopsis: "What this issue is about." }],
    research: [{ title: "Links", text: "" }],
    notes: [
      { title: "Ideas", icon: "lightbulb", text: "- " },
      { title: "Readers' questions", icon: "message-circle", text: "- " },
    ],
  },
];

/** A template by id, or the default template for a kind. */
export function templateFor(input: { template?: string | undefined; kind?: ProjectKind | undefined }): ProjectTemplateInfo {
  const found = input.template ? PROJECT_TEMPLATES.find((t) => t.id === input.template) : undefined;
  if (found) return found;
  const kind = input.kind ?? "novel";
  const byKind = { novel: "novel", nonfiction: "thesis", screenplay: "screenplay", article: "blog" }[kind];
  return PROJECT_TEMPLATES.find((t) => t.id === byKind)!;
}

export interface OutlineLine {
  title: string;
  folder: boolean;
  depth: number;
  /** The starter synopsis, if any: what goes in it. */
  synopsis?: string;
}

/** A template's Draft as indented lines, for a preview. */
export function templateOutline(t: ProjectTemplate, max = 14): OutlineLine[] {
  const out: OutlineLine[] = [];
  const walk = (nodes: TemplateNode[], depth: number) => {
    for (const n of nodes) {
      if (out.length >= max) return;
      out.push({ title: n.title, folder: !!n.folder, depth, ...(n.synopsis ? { synopsis: n.synopsis } : {}) });
      if (n.children) walk(n.children, depth + 1);
    }
  };
  walk(t.draft, 0);
  return out;
}

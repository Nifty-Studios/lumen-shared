// Compile: turns a writing project's Draft into a finished manuscript. The binder is read into
// one intermediate manuscript (a flat list of items: title page, headings, scene breaks,
// paragraphs, script elements), shaped by a preset (what each binder level becomes, numbering,
// separators, fonts). Writers then turn that into Markdown, HTML, plain text, Word, ePub, PDF,
// Fountain or Final Draft. Pure functions: the device gathers the source (client/writing.ts).

import type { RichText } from "../model";
import type { Block } from "../schema/client";
import { plainText } from "../text";
import { countWords } from "../writing";
import type { StoredTable } from "../editor/convert";
import { byAuthor, citeInText, CITE_STYLES, reference, type CiteStyle, type Source } from "../writing/cite";

// ---- source ------------------------------------------------------------------------------------

/** One binder node with its own blocks, as gathered from the device. */
export interface SourceNode {
  id: string;
  title: string;
  folder: boolean;
  include: boolean;
  page: Block;
  children: SourceNode[];
}

export interface CompileSource {
  title: string;
  kind: "novel" | "nonfiction" | "screenplay" | "article";
  /** The Draft's children, in order. */
  draft: SourceNode[];
  /** Every block in the project by id (the documents' text). */
  blocks: Map<string, Block>;
  /** Sources the text can cite. */
  sources?: Source[] | undefined;
}

// ---- options -----------------------------------------------------------------------------------

export type Format = "docx" | "pdf" | "epub" | "md" | "html" | "txt" | "fountain" | "fdx";
export type PresetId = "manuscript" | "paperback" | "ebook" | "screenplay" | "thesis" | "blog";

export interface CompileOptions {
  title: string;
  author: string;
  /** A title page first (with the word count, for a submission manuscript). */
  titlePage: boolean;
  /** Document titles become headings (non-fiction, articles), or documents just follow on with a scene break between (fiction). */
  docTitles: boolean;
  /** Between documents in one chapter, when their titles aren't shown. */
  separator: string;
  /** "Chapter One", "Chapter 1", or the folder's own title. */
  numbering: "words" | "digits" | "none";
  /** Each top-level heading starts a new page. */
  chapterBreak: boolean;
  font: "serif" | "mono";
  /** 1 single, 1.5, 2 double. */
  lineHeight: number;
  /** Indent the first line of each paragraph (except after a heading or break). */
  indent: boolean;
  page: "letter" | "a4" | "6x9" | "a5" | "legal";
  /** Leave out documents whose "include" is off. */
  onlyIncluded: boolean;
  /** Margins in inches (default 1"). */
  margins?: { top: number; right: number; bottom: number; left: number } | undefined;
  /** Text at the top and bottom of every page ("{page}" becomes the page number). */
  header?: string | undefined;
  footer?: string | undefined;
  /** Number the pages (in the footer, unless the footer already has {page}). */
  pageNumbers?: boolean | undefined;
  /** Pages turned on their side (wider than tall). */
  landscape?: boolean | undefined;
  /** How citations and the reference list are written (default APA). */
  citations?: CiteStyle | undefined;
}

export interface Preset {
  id: PresetId;
  name: string;
  blurb: string;
  formats: Format[];
  options: Omit<CompileOptions, "title" | "author">;
}

export const PRESETS: Preset[] = [
  {
    id: "manuscript",
    name: "Standard manuscript",
    blurb: "For agents and editors: double-spaced, title page, # between scenes.",
    formats: ["docx", "pdf", "txt"],
    options: { titlePage: true, docTitles: false, separator: "#", numbering: "words", chapterBreak: true, font: "serif", lineHeight: 2, indent: true, page: "letter", onlyIncluded: true },
  },
  {
    id: "paperback",
    name: "Paperback",
    blurb: "A 6×9 book interior, ready to print.",
    formats: ["pdf", "docx"],
    options: { titlePage: true, docTitles: false, separator: "* * *", numbering: "words", chapterBreak: true, font: "serif", lineHeight: 1.3, indent: true, page: "6x9", onlyIncluded: true },
  },
  {
    id: "ebook",
    name: "eBook",
    blurb: "An ePub for Kindle, Apple Books and every e-reader.",
    formats: ["epub", "html"],
    options: { titlePage: true, docTitles: false, separator: "* * *", numbering: "words", chapterBreak: true, font: "serif", lineHeight: 1.4, indent: true, page: "a4", onlyIncluded: true },
  },
  {
    id: "screenplay",
    name: "Screenplay",
    blurb: "US format in Courier, for Final Draft, Fountain or PDF.",
    formats: ["pdf", "fdx", "fountain"],
    options: { titlePage: true, docTitles: false, separator: "", numbering: "none", chapterBreak: false, font: "mono", lineHeight: 1, indent: false, page: "letter", onlyIncluded: true },
  },
  {
    id: "thesis",
    name: "Thesis or report",
    blurb: "Numbered headings, 1.5 spacing, sections titled.",
    formats: ["docx", "pdf", "md"],
    options: { titlePage: true, docTitles: true, separator: "", numbering: "digits", chapterBreak: true, font: "serif", lineHeight: 1.5, indent: false, page: "a4", onlyIncluded: true },
  },
  {
    id: "blog",
    name: "Blog post",
    blurb: "Clean Markdown or HTML to paste into your site.",
    formats: ["md", "html", "txt"],
    options: { titlePage: false, docTitles: true, separator: "", numbering: "none", chapterBreak: false, font: "serif", lineHeight: 1.5, indent: false, page: "a4", onlyIncluded: true },
  },
];

export const FORMAT_INFO: Record<Format, { name: string; ext: string; mime: string }> = {
  docx: { name: "Word", ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  pdf: { name: "PDF", ext: "pdf", mime: "application/pdf" },
  epub: { name: "ePub", ext: "epub", mime: "application/epub+zip" },
  md: { name: "Markdown", ext: "md", mime: "text/markdown" },
  html: { name: "Web page", ext: "html", mime: "text/html" },
  txt: { name: "Plain text", ext: "txt", mime: "text/plain" },
  fountain: { name: "Fountain", ext: "fountain", mime: "text/plain" },
  fdx: { name: "Final Draft", ext: "fdx", mime: "application/xml" },
};

export const presetFor = (kind: CompileSource["kind"]): PresetId =>
  kind === "screenplay" ? "screenplay" : kind === "nonfiction" ? "thesis" : kind === "article" ? "blog" : "manuscript";

// ---- the intermediate manuscript ----------------------------------------------------------------

export interface Run {
  text: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  code?: boolean;
  href?: string;
  /** A footnote on this run (comments are dropped at compile). */
  note?: string;
  /** A font family and a size in points, when the writer chose them. */
  font?: string;
  size?: number;
  /** A citation: "key" or "key|page" (its text is replaced by the formatted citation). */
  cite?: string;
  /** Raised or lowered small text. */
  sup?: boolean;
  sub?: boolean;
  /** Text and highlight colors as hex (from the editor's color names, see `INK`). */
  color?: string;
  bg?: string;
}

export type ScreenElement = "scene" | "action" | "character" | "parenthetical" | "dialogue" | "transition";

export type Item =
  | { kind: "heading"; level: 1 | 2 | 3; text: string; /** "Chapter One" shown above the title, if any. */ label?: string; pageBreak: boolean }
  | { kind: "break"; text: string }
  | { kind: "para"; style: "p" | "quote" | "code" | "bullet" | "number" | "todo"; runs: Run[]; depth: number; first: boolean; checked?: boolean; n?: number }
  | { kind: "subhead"; level: 2 | 3; runs: Run[] }
  | { kind: "image"; src: string; caption: string }
  | { kind: "divider" }
  | { kind: "table"; rows: { cells: { runs: Run[]; colspan?: number; rowspan?: number; align?: string; background?: string }[] }[]; headerRows: number }
  | { kind: "pagebreak" }
  /** A table of contents, filled from the headings by each writer. */
  | { kind: "toc" }
  | { kind: "screen"; element: ScreenElement; text: string };

export interface Manuscript {
  title: string;
  author: string;
  options: CompileOptions;
  items: Item[];
  words: number;
}

const NUMBER_WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

/** 1 → "One", 42 → "Forty-Two", up to 999. */
export function numberWords(n: number): string {
  if (n < 20) return NUMBER_WORDS[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${NUMBER_WORDS[n % 10]}` : "");
  if (n < 1000) return `${NUMBER_WORDS[Math.floor(n / 100)]} Hundred${n % 100 ? ` and ${numberWords(n % 100)}` : ""}`;
  return String(n);
}

/** The editor's color names as printed ink and highlighter (the same shades BlockNote shows on light paper). */
export const INK: Record<string, string> = { gray: "#787774", brown: "#64473a", red: "#d44c47", orange: "#cb6d1a", yellow: "#c19a00", green: "#448361", blue: "#337ea9", purple: "#9065b0", pink: "#c14c8a" };
export const HIGHLIGHT: Record<string, string> = { gray: "#ebeced", brown: "#e9e5e3", red: "#fbe4e4", orange: "#f6e9d9", yellow: "#fbf3db", green: "#ddedea", blue: "#ddebf1", purple: "#eae4f2", pink: "#f4dfeb" };

export function runsOf(rt: RichText | undefined): Run[] {
  return (rt ?? []).map((s) => {
    const r: Run = { text: s.text };
    for (const m of s.marks ?? []) {
      if (m.type === "bold") r.b = true;
      else if (m.type === "italic") r.i = true;
      else if (m.type === "underline") r.u = true;
      else if (m.type === "strike") r.s = true;
      else if (m.type === "code") r.code = true;
      else if (m.type === "link" && m.value) r.href = m.value;
      else if (m.type === "footnote" && m.value) r.note = m.value;
      else if (m.type === "font" && m.value && m.value !== "Default") r.font = m.value;
      else if (m.type === "size" && Number(m.value) > 0) r.size = Number(m.value);
      else if (m.type === "cite" && m.value) r.cite = m.value;
      else if (m.type === "superscript") r.sup = true;
      else if (m.type === "subscript") r.sub = true;
      else if (m.type === "color" && m.value && INK[m.value]) r.color = INK[m.value]!;
      else if (m.type === "background" && m.value && HIGHLIGHT[m.value]) r.bg = HIGHLIGHT[m.value]!;
    }
    return r;
  });
}

const SCREEN_TYPES: Record<string, ScreenElement> = {
  scene_heading: "scene",
  action: "action",
  character: "character",
  parenthetical: "parenthetical",
  dialogue: "dialogue",
  transition: "transition",
};

/** A document's own blocks as items. */
function docItems(page: Block, blocks: Map<string, Block>, screenplay: boolean): Item[] {
  const out: Item[] = [];
  let first = true;
  let n = 0;
  const walk = (ids: string[], depth: number) => {
    for (const id of ids) {
      const b = blocks.get(id);
      if (!b || !b.alive || b.type === "page" || b.type === "snapshot") continue;
      const runs = runsOf(b.properties.title);
      if (b.type !== "numbered_list") n = 0;
      const screen = SCREEN_TYPES[b.type];
      if (screen) out.push({ kind: "screen", element: screen, text: plainText(b.properties.title) });
      else if (b.type === "header" || b.type === "sub_header" || b.type === "sub_sub_header") {
        out.push({ kind: "subhead", level: b.type === "header" ? 2 : 3, runs });
        first = true;
        walk(b.content, depth);
        continue;
      } else if (b.type === "divider") {
        out.push({ kind: "divider" });
        first = true;
      } else if (b.type === "page_break") {
        out.push({ kind: "pagebreak" });
        first = true;
      } else if (b.type === "toc") {
        out.push({ kind: "toc" });
        first = true;
      } else if (b.type === "table") {
        const t = b.properties.table as unknown as StoredTable | undefined;
        out.push({
          kind: "table",
          headerRows: t?.header_rows ?? 0,
          rows: (t?.rows ?? []).map((r) => ({
            cells: r.cells.map((c) => ({
              runs: runsOf(c.text),
              ...(c.colspan ? { colspan: c.colspan } : {}),
              ...(c.rowspan ? { rowspan: c.rowspan } : {}),
              ...(c.align ? { align: c.align } : {}),
              ...(c.background ? { background: c.background } : {}),
            })),
          })),
        });
        first = true;
      } else if (b.type === "image") {
        const src = typeof b.properties.source === "string" ? b.properties.source : "";
        if (src) out.push({ kind: "image", src, caption: plainText(b.properties.caption) });
      } else if (screenplay && b.type === "text") out.push({ kind: "screen", element: "action", text: plainText(b.properties.title) });
      else {
        const style = b.type === "quote" || b.type === "callout" ? "quote" : b.type === "code" ? "code" : b.type === "bulleted_list" ? "bullet" : b.type === "numbered_list" ? "number" : b.type === "to_do" ? "todo" : "p";
        if (!runs.length && style === "p") {
          walk(b.content, depth);
          continue;
        }
        out.push({ kind: "para", style, runs, depth, first, ...(style === "todo" ? { checked: b.properties.checked === true } : {}), ...(style === "number" ? { n: ++n } : {}) });
        first = false;
      }
      walk(b.content, depth + 1);
    }
  };
  walk(page.content, 0);
  return out;
}

/** The Draft as one manuscript, shaped by the options. */
export function buildManuscript(source: CompileSource, options: CompileOptions): Manuscript {
  const screenplay = source.kind === "screenplay";
  const items: Item[] = [];
  // How deep the folders go: the deepest folder level holds chapters, the ones above parts.
  const depthOf = (nodes: SourceNode[]): number => Math.max(0, ...nodes.filter((n) => n.folder).map((n) => 1 + depthOf(n.children)));
  const folderLevels = depthOf(source.draft);
  let chapter = 0;
  let prevDoc = false;
  let topSeen = false;

  const visit = (nodes: SourceNode[], depth: number) => {
    for (const node of nodes) {
      if (options.onlyIncluded && !node.include) continue;
      if (node.folder) {
        // A folder at the deepest level is a chapter; above it, a part.
        const isChapter = depth === folderLevels - 1;
        const level = Math.min(3, depth + 1) as 1 | 2 | 3;
        let label: string | undefined;
        let text = node.title;
        if (isChapter && options.numbering !== "none" && !screenplay) {
          chapter++;
          label = options.numbering === "words" ? `Chapter ${numberWords(chapter)}` : `${chapter}`;
          // A folder just called "Chapter 3" gets the numbered label only.
          if (/^chapter\s+[\w-]+$/i.test(text.trim())) {
            text = label;
            label = undefined;
          }
        }
        if (!screenplay || depth < folderLevels - 1) items.push({ kind: "heading", level, text, ...(label ? { label } : {}), pageBreak: options.chapterBreak && (level === 1 || isChapter) && topSeen });
        topSeen = true;
        prevDoc = false;
        // A folder can carry text of its own.
        items.push(...docItems(node.page, source.blocks, screenplay));
        visit(node.children, depth + 1);
        prevDoc = false;
      } else {
        const body = docItems(node.page, source.blocks, screenplay);
        if (options.docTitles) {
          items.push({ kind: "heading", level: Math.min(3, folderLevels + 1) as 1 | 2 | 3, text: node.title, pageBreak: options.chapterBreak && folderLevels === 0 && topSeen });
          topSeen = true;
        } else if (prevDoc && options.separator && body.length) items.push({ kind: "break", text: options.separator });
        items.push(...body);
        if (body.length) prevDoc = true;
        visit(node.children, depth + 1);
      }
    }
  };
  visit(source.draft, 0);

  // Citations: each becomes its formatted text, and the sources cited make the reference list.
  const style = options.citations ?? "apa";
  const byKey = new Map((source.sources ?? []).map((s) => [s.key, s]));
  const cited = new Set<string>();
  const formatRuns = (runs: Run[]) => {
    for (const r of runs) {
      if (!r.cite) continue;
      const [key = "", page = ""] = r.cite.split("|");
      cited.add(key);
      r.text = citeInText(byKey.get(key), style, page);
    }
  };
  for (const it of items) {
    if (it.kind === "para" || it.kind === "subhead") formatRuns(it.runs);
    else if (it.kind === "table") for (const row of it.rows) for (const c of row.cells) formatRuns(c.runs);
  }
  const list = [...cited].flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])).sort(byAuthor);
  if (list.length) {
    items.push({ kind: "heading", level: 1, text: CITE_STYLES.find((c) => c.id === style)!.heading, pageBreak: options.chapterBreak });
    for (const s of list)
      items.push({
        kind: "para",
        style: "p",
        depth: 0,
        first: true,
        // *Asterisks* in a reference mark the italic part (a title or journal).
        runs: reference(s, style)
          .split("*")
          .map((text, i): Run => (i % 2 ? { text, i: true } : { text }))
          .filter((r) => r.text),
      });
  }

  // Paragraphs right after a heading or a break aren't indented.
  let after = true;
  for (const it of items) {
    if (it.kind === "para") {
      if (after) it.first = true;
      after = false;
    } else if (it.kind !== "image") after = true;
  }

  const words = items.reduce(
    (n, it) => n + (it.kind === "para" || it.kind === "subhead" ? countWords(it.runs.map((r) => r.text).join("")) : it.kind === "screen" ? countWords(it.text) : 0),
    0,
  );
  return { title: options.title, author: options.author, options, items, words };
}

/** "about 80,000 words": a submission rounds to the nearest hundred (thousand above 10,000 isn't needed). */
export const roundedWords = (n: number) => (n < 1000 ? `${n.toLocaleString("en-US")} words` : `about ${(Math.round(n / 100) * 100).toLocaleString("en-US")} words`);

/** One page (a Word-style document) as a compile source: its own blocks, no binder. */
export function pageSource(page: Block, blocks: Map<string, Block>): CompileSource {
  return { title: plainText(page.properties.title) || "Untitled", kind: "article", draft: [{ id: page.id, title: plainText(page.properties.title), folder: false, include: true, page, children: [] }], blocks };
}

/** Page layout as stored on a page (format.layout), for the editor's page view and exports. */
export interface PageLayout {
  size: CompileOptions["page"];
  margins: { top: number; right: number; bottom: number; left: number };
  header: string;
  footer: string;
  pageNumbers: boolean;
  /** Line spacing: 1, 1.15, 1.5, 2. */
  lineHeight: number;
  font: string;
  fontSize: number;
  /** Print the page's title as its first heading. */
  showTitle: boolean;
  /** Pages turned on their side. */
  landscape?: boolean;
}

export const DEFAULT_LAYOUT: PageLayout = { size: "a4", margins: { top: 1, right: 1, bottom: 1, left: 1 }, header: "", footer: "", pageNumbers: true, lineHeight: 1.15, font: "Default", fontSize: 12, showTitle: true };

export function readLayout(format: Record<string, unknown>): PageLayout | undefined {
  const l = format.layout as Partial<PageLayout> | undefined;
  if (!l || typeof l !== "object") return undefined;
  return { ...DEFAULT_LAYOUT, ...l, margins: { ...DEFAULT_LAYOUT.margins, ...(l.margins ?? {}) } };
}

/** Export options for a single page, from its layout. */
export function pageOptions(title: string, author: string, layout: PageLayout = DEFAULT_LAYOUT): CompileOptions {
  return {
    title,
    author,
    titlePage: false,
    docTitles: layout.showTitle,
    separator: "",
    numbering: "none",
    chapterBreak: false,
    font: layout.font === "Courier New" ? "mono" : "serif",
    lineHeight: layout.lineHeight,
    indent: false,
    page: layout.size,
    onlyIncluded: true,
    margins: layout.margins,
    header: layout.header,
    footer: layout.footer,
    pageNumbers: layout.pageNumbers,
    landscape: !!layout.landscape,
  };
}

/** Page sizes in inches. */
export const PAGE_SIZES: Record<CompileOptions["page"], { w: number; h: number; name: string }> = {
  a4: { w: 8.27, h: 11.69, name: "A4" },
  letter: { w: 8.5, h: 11, name: "Letter" },
  legal: { w: 8.5, h: 14, name: "Legal" },
  a5: { w: 5.83, h: 8.27, name: "A5" },
  "6x9": { w: 6, h: 9, name: "6 × 9 in" },
};

/** A page's sheet in inches, turned when it's landscape. */
export function sheetOf(page: CompileOptions["page"], landscape?: boolean): { w: number; h: number; name: string } {
  const s = PAGE_SIZES[page] ?? PAGE_SIZES.a4;
  return landscape ? { ...s, w: s.h, h: s.w } : s;
}

/** The headings, for writers that build a table of contents themselves. */
export const tocEntries = (items: Item[]) =>
  items.flatMap((i, n) =>
    i.kind === "heading" ? [{ n, level: i.level, text: i.label && i.label !== i.text ? `${i.label}: ${i.text}` : i.text }] : i.kind === "subhead" ? [{ n, level: i.level, text: plain(i.runs) }] : [],
  );

export const plain = (runs: Run[]) => runs.map((r) => r.text).join("");

/** Footnotes in the order they appear, numbered from 1, for writers that list them. */
export class Notes {
  readonly list: string[] = [];
  /** Adds a note and returns its number. */
  add(note: string) {
    this.list.push(note);
    return this.list.length;
  }
}

export { toMarkdown, toText, toHtml, toFountain, toFdx, htmlItems, manuscriptCss } from "./text";
export { toEpub } from "./epub";
export { parseFountain, type FountainScript } from "./fountain";
export { CITE_STYLES, citeInText, parseBibtex, reference, type CiteStyle, type Source } from "../writing/cite";
export { toDocx } from "./docx";
export { toPdf, type PdfMakeLike } from "./pdf";

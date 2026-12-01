// PDF through pdfmake (MIT), using the standard Times and Courier fonts so nothing has to be
// embedded. The caller passes its pdfmake (the browser build on desktop, with the Times and
// Courier font containers added), so this file loads nothing by itself.

import type { Manuscript, Run } from "./index";
import { Notes, plain, roundedWords } from "./index";

/** The bit of pdfmake this uses. */
export interface PdfMakeLike {
  createPdf(doc: Record<string, unknown>): { getBuffer(): Promise<Uint8Array | ArrayBuffer | { buffer: ArrayBuffer }> };
}

const PT = 72;
const PAGE = { letter: { width: 8.5 * PT, height: 11 * PT }, a4: "A4", "6x9": { width: 6 * PT, height: 9 * PT } } as const;

/** Standard fonts as pdfmake names them (see pdfmake/build/standard-fonts). */
export const PDF_FONTS = {
  Times: { normal: "Times-Roman", bold: "Times-Bold", italics: "Times-Italic", bolditalics: "Times-BoldItalic" },
  Courier: { normal: "Courier", bold: "Courier-Bold", italics: "Courier-Oblique", bolditalics: "Courier-BoldOblique" },
};

// Standard fonts only cover Windows-1252; anything else would print as nothing.
const safe = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff–—€]/g, "?");

function runs(rs: Run[], notes?: Notes) {
  return rs.flatMap((r) => [
    {
      text: safe(r.text),
      bold: r.b,
      italics: r.i,
      decoration: r.u ? "underline" : r.s ? "lineThrough" : undefined,
      ...(r.code ? { font: "Courier" } : {}),
      ...(r.href ? { link: r.href, color: "#1a4f9c" } : {}),
    },
    // A footnote: its number raised after the words, the note listed at the end.
    ...(r.note && notes ? [{ text: String(notes.add(r.note)), sup: true, fontSize: 8 }] : []),
  ]);
}

export async function toPdf(m: Manuscript, pdfMake: PdfMakeLike): Promise<Uint8Array> {
  const o = m.options;
  const font = o.font === "mono" ? "Courier" : "Times";
  const size = 12;
  const lineHeight = o.lineHeight * (font === "Courier" ? 1 : 1.15);
  const manuscript = o.titlePage && o.lineHeight >= 2;
  const pageSize = PAGE[o.page];
  const pageHeight = typeof pageSize === "string" ? 842 : pageSize.height;
  const content: Record<string, unknown>[] = [];
  const notes = new Notes();
  const surname = m.author.trim().split(/\s+/).pop() ?? "";

  if (o.titlePage) {
    if (manuscript)
      content.push({
        columns: [{ text: safe(m.author) }, { text: roundedWords(m.words), alignment: "right" }],
      });
    content.push({ text: safe(font === "Courier" ? m.title.toUpperCase() : m.title), fontSize: manuscript ? size : 26, bold: !manuscript, alignment: "center", margin: [0, pageHeight * 0.28, 0, 12] });
    if (m.author) content.push({ text: safe(manuscript || font === "Courier" ? `by ${m.author}` : m.author), alignment: "center", fontSize: manuscript ? size : 14 });
    content.push({ text: "", pageBreak: "after" });
  }

  for (const it of m.items) {
    switch (it.kind) {
      case "heading":
        content.push({
          stack: [
            ...(it.label && it.label !== it.text ? [{ text: safe(it.label).toUpperCase(), fontSize: 10, characterSpacing: 1.5, margin: [0, 0, 0, 6] }] : []),
            { text: safe(it.text), fontSize: manuscript ? size : [20, 16, 14][it.level - 1], bold: !manuscript && it.level > 1 },
          ],
          alignment: "center",
          pageBreak: it.pageBreak ? "before" : undefined,
          margin: [0, it.pageBreak ? pageHeight * (manuscript ? 0.25 : 0.15) : 24, 0, 18],
          headlineLevel: it.level,
        });
        break;
      case "subhead":
        content.push({ text: runs(it.runs, notes), bold: true, fontSize: it.level === 2 ? 13 : 12, margin: [0, 12, 0, 6] });
        break;
      case "break":
        content.push({ text: safe(it.text), alignment: "center", margin: [0, 6, 0, 6] });
        break;
      case "divider":
        content.push({ text: " ", margin: [0, 6, 0, 6] });
        break;
      case "image":
        if (/^data:image\/(png|jpe?g);base64,/.test(it.src)) content.push({ image: it.src, fit: [360, 300], alignment: "center", margin: [0, 8, 0, 4] });
        if (it.caption) content.push({ text: safe(it.caption), italics: true, alignment: "center", fontSize: 10, margin: [0, 0, 0, 8] });
        break;
      case "screen": {
        const text = safe(it.element === "parenthetical" && !it.text.startsWith("(") ? `(${it.text})` : it.text);
        // US format on a 6" text column: character 2.2" in, parenthetical 1.6", dialogue 1"–2.5".
        const margins: Record<string, [number, number, number, number]> = {
          scene: [0, 12, 0, 0],
          action: [0, 12, 0, 0],
          character: [2.2 * PT, 12, 0, 0],
          parenthetical: [1.6 * PT, 0, 2 * PT, 0],
          dialogue: [1 * PT, 0, 1.5 * PT, 0],
          transition: [0, 12, 0, 0],
        };
        const upper = it.element === "scene" || it.element === "character" || it.element === "transition";
        content.push({ text: upper ? text.toUpperCase() : text, font: "Courier", margin: margins[it.element], alignment: it.element === "transition" ? "right" : "left", bold: it.element === "scene" && !manuscript });
        break;
      }
      case "para": {
        const ind = it.depth * 18;
        if (it.style === "bullet") content.push({ ul: [{ text: runs(it.runs, notes) }], margin: [ind, 0, 0, 2] });
        else if (it.style === "number") content.push({ ol: [{ text: runs(it.runs, notes) }], start: it.n ?? 1, margin: [ind, 0, 0, 2] });
        else if (it.style === "todo") content.push({ text: [{ text: it.checked ? "[x] " : "[ ] " }, ...runs(it.runs, notes)], margin: [ind, 0, 0, 2] });
        else if (it.style === "quote") content.push({ text: runs(it.runs, notes), italics: true, margin: [36, 4, 36, 4] });
        else if (it.style === "code") content.push({ text: safe(plain(it.runs)), font: "Courier", fontSize: 10, margin: [0, 4, 0, 4], preserveLeadingSpaces: true });
        else content.push({ text: runs(it.runs, notes), leadingIndent: o.indent && !it.first ? 36 : 0, margin: [0, 0, 0, o.indent ? 0 : 8] });
      }
    }
  }
  if (notes.list.length) {
    content.push({ text: "Notes", fontSize: 14, alignment: "center", pageBreak: "before", margin: [0, 24, 0, 18] });
    content.push({ ol: notes.list.map((n) => ({ text: safe(n), fontSize: 10, margin: [0, 0, 0, 4] })), lineHeight: 1.2 });
  }

  const doc = {
    pageSize,
    pageMargins: o.page === "6x9" ? [54, 54, 45, 54] : [PT, PT, PT, PT],
    info: { title: m.title, author: m.author, creator: "Lumen" },
    defaultStyle: { font, fontSize: size, lineHeight },
    content,
    header: manuscript
      ? (page: number) => (page > 1 ? { text: safe(`

${surname} / ${m.title.toUpperCase().slice(0, 40)} / ${page - 1}       `), alignment: "right", fontSize: size, font, lineHeight: 1 } : null)
      : undefined,
    footer: manuscript ? undefined : (page: number) => (page > 1 || !o.titlePage ? { text: `
${page}`, alignment: "center", fontSize: 9, lineHeight: 1 } : { text: "" }),
    // Margins inside page headers trip pdfmake 0.3.15, so header text is pushed down with newlines.
    // Keep a heading with what follows.
    pageBreakBefore: (node: { headlineLevel?: number; startPosition: { top: number } }, following: unknown[]) => !!node.headlineLevel && following.length === 0,
  };
  const out = await pdfMake.createPdf(doc).getBuffer();
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  return new Uint8Array((out as { buffer: ArrayBuffer }).buffer);
}

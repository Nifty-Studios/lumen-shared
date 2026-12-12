// PDF through pdfmake (MIT), using the standard Times and Courier fonts so nothing has to be
// embedded. The caller passes its pdfmake (the browser build on desktop, with the Times and
// Courier font containers added), so this file loads nothing by itself.

import type { Manuscript, Run } from "./index";
import { Notes, plain, roundedWords, sheetOf } from "./index";

/** The bit of pdfmake this uses. */
export interface PdfMakeLike {
  createPdf(doc: Record<string, unknown>): { getBuffer(): Promise<Uint8Array | ArrayBuffer | { buffer: ArrayBuffer }> };
}

const PT = 72;

/** Standard fonts as pdfmake names them (see pdfmake/build/standard-fonts). */
export const PDF_FONTS = {
  Times: { normal: "Times-Roman", bold: "Times-Bold", italics: "Times-Italic", bolditalics: "Times-BoldItalic" },
  Courier: { normal: "Courier", bold: "Courier-Bold", italics: "Courier-Oblique", bolditalics: "Courier-BoldOblique" },
  Helvetica: { normal: "Helvetica", bold: "Helvetica-Bold", italics: "Helvetica-Oblique", bolditalics: "Helvetica-BoldOblique" },
};

const SANS = /arial|calibri|verdana|helvetica|segoe|inter|roboto|tahoma|trebuchet/i;
const MONO = /courier|mono|consolas|cascadia/i;
/** The standard PDF font closest to a chosen font family. */
export const pdfFont = (family: string | undefined, fallback: string) => (!family ? fallback : MONO.test(family) ? "Courier" : SANS.test(family) ? "Helvetica" : "Times");

const FILL: Record<string, string> = { gray: "#EDEDEB", brown: "#F4EEEE", red: "#FBE4E4", orange: "#FBEDE0", yellow: "#FBF3DB", green: "#EDF3EC", blue: "#E7F3F8", purple: "#F4F0F7", pink: "#F9F1F5" };

/** Header or footer text with {page} filled in. */
const fillPage = (text: string, page: number, pages: number) => text.replaceAll("{page}", String(page)).replaceAll("{pages}", String(pages));

// Standard fonts only cover Windows-1252; anything else would print as nothing.
const safe = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff–—€]/g, "?");

function runs(rs: Run[], notes?: Notes, base = "Times") {
  return rs.flatMap((r) => [
    {
      text: safe(r.text),
      ...(r.font ? { font: pdfFont(r.font, base) } : {}),
      ...(r.size ? { fontSize: r.size } : {}),
      bold: r.b,
      italics: r.i,
      decoration: r.u ? "underline" : r.s ? "lineThrough" : undefined,
      ...(r.code ? { font: "Courier" } : {}),
      ...(r.sup ? { sup: true } : r.sub ? { sub: true } : {}),
      ...(r.color ? { color: r.color } : {}),
      ...(r.bg ? { background: r.bg } : {}),
      ...(r.href ? { link: r.href, color: "#1a4f9c" } : {}),
    },
    // A footnote: its number raised after the words, the note listed at the end.
    ...(r.note && notes ? [{ text: String(notes.add(r.note)), sup: true, fontSize: 8 }] : []),
  ]);
}

export async function toPdf(m: Manuscript, pdfMake: PdfMakeLike): Promise<Uint8Array> {
  const o = m.options;
  const font = o.font === "mono" ? "Courier" : "Times";
  const sz = sheetOf(o.page, o.landscape);
  const size = 12;
  const lineHeight = o.lineHeight * (font === "Courier" ? 1 : 1.15);
  const manuscript = o.titlePage && o.lineHeight >= 2;
  // An object, never [w, h]: pdfmake 0.3 crashes laying out headers with an array size.
  const pageSize = { width: Math.round(sz.w * PT), height: Math.round(sz.h * PT) };
  const pageHeight = pageSize.height;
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
            { text: safe(it.text), fontSize: manuscript ? size : [20, 16, 14][it.level - 1], bold: !manuscript && it.level > 1, tocItem: true, tocMargin: [(it.level - 1) * 14, 0, 0, 2] },
          ],
          alignment: "center",
          pageBreak: it.pageBreak ? "before" : undefined,
          margin: [0, it.pageBreak ? pageHeight * (manuscript ? 0.25 : 0.15) : 24, 0, 18],
          headlineLevel: it.level,
        });
        break;
      case "subhead":
        content.push({ text: runs(it.runs, notes, font), bold: true, fontSize: it.level === 2 ? 16 : 13, margin: [0, 12, 0, 6], tocItem: true, tocMargin: [(it.level - 1) * 14, 0, 0, 2] });
        break;
      case "break":
        content.push({ text: safe(it.text), alignment: "center", margin: [0, 6, 0, 6] });
        break;
      case "divider":
        content.push({ text: " ", margin: [0, 6, 0, 6] });
        break;
      case "pagebreak":
        content.push({ text: "", pageBreak: "after" });
        break;
      case "toc":
        content.push({ toc: { title: { text: "Contents", fontSize: 14, bold: true, margin: [0, 0, 0, 10] }, numberStyle: { fontSize: 10 } }, margin: [0, 0, 0, 16] });
        break;
      case "table": {
        if (!it.rows.length) break;
        const cols = Math.max(...it.rows.map((r) => r.cells.reduce((n, c) => n + (c.colspan ?? 1), 0)));
        const body = it.rows.map((r, ri) => {
          const row: Record<string, unknown>[] = [];
          for (const c of r.cells) {
            row.push({
              text: runs(c.runs, notes, font),
              bold: ri < it.headerRows,
              alignment: c.align === "center" ? "center" : c.align === "right" ? "right" : "left",
              ...(c.colspan ? { colSpan: c.colspan } : {}),
              ...(c.rowspan ? { rowSpan: c.rowspan } : {}),
              ...(c.background && FILL[c.background.replace(/_background$/, "")] ? { fillColor: FILL[c.background.replace(/_background$/, "")] } : {}),
            });
            // pdfmake wants a placeholder for each spanned column.
            for (let k = 1; k < (c.colspan ?? 1); k++) row.push({});
          }
          while (row.length < cols) row.push({ text: "" });
          return row;
        });
        content.push({ table: { headerRows: it.headerRows, widths: Array(cols).fill("*"), body }, layout: "lightHorizontalLines", margin: [0, 6, 0, 10], lineHeight: 1.15 });
        break;
      }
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
        if (it.style === "bullet") content.push({ ul: [{ text: runs(it.runs, notes, font) }], margin: [ind, 0, 0, 2] });
        else if (it.style === "number") content.push({ ol: [{ text: runs(it.runs, notes, font) }], start: it.n ?? 1, margin: [ind, 0, 0, 2] });
        else if (it.style === "todo") content.push({ text: [{ text: it.checked ? "[x] " : "[ ] " }, ...runs(it.runs, notes, font)], margin: [ind, 0, 0, 2] });
        else if (it.style === "quote") content.push({ text: runs(it.runs, notes, font), italics: true, margin: [36, 4, 36, 4] });
        else if (it.style === "code") content.push({ text: safe(plain(it.runs)), font: "Courier", fontSize: 10, margin: [0, 4, 0, 4], preserveLeadingSpaces: true });
        else content.push({ text: runs(it.runs, notes, font), leadingIndent: o.indent && !it.first ? 36 : 0, margin: [0, 0, 0, o.indent ? 0 : 8] });
      }
    }
  }
  if (notes.list.length) {
    content.push({ text: "Notes", fontSize: 14, alignment: "center", pageBreak: "before", margin: [0, 24, 0, 18] });
    content.push({ ol: notes.list.map((n) => ({ text: safe(n), fontSize: 10, margin: [0, 0, 0, 4] })), lineHeight: 1.2 });
  }

  const doc = {
    pageSize,
    pageMargins: o.margins
      ? [o.margins.left * PT, o.margins.top * PT, o.margins.right * PT, o.margins.bottom * PT]
      : o.page === "6x9"
        ? [54, 54, 45, 54]
        : [PT, PT, PT, PT],
    info: { title: m.title, author: m.author, creator: "Lumen" },
    defaultStyle: { font, fontSize: size, lineHeight },
    content,
    header: manuscript
      ? (page: number) => (page > 1 ? { text: safe(`\n\n${surname} / ${m.title.toUpperCase().slice(0, 40)} / ${page - 1}       `), alignment: "right", fontSize: size, font, lineHeight: 1 } : { text: "" })
      : o.header
        ? (page: number, pages: number) => ({ text: safe(`\n\n${fillPage(o.header!, page, pages)}`), alignment: "center", fontSize: 9, color: "#555555", lineHeight: 1 })
        : undefined,
    footer: manuscript
      ? undefined
      : (page: number, pages: number) => {
          if (o.titlePage && page === 1) return { text: "" };
          const text = o.footer ? (o.pageNumbers && !o.footer.includes("{page}") ? `${o.footer}   {page}` : o.footer) : o.pageNumbers === false ? "" : "{page}";
          return { text: safe(`\n${fillPage(text, page, pages)}`), alignment: "center", fontSize: 9, color: "#555555", lineHeight: 1 };
        },
    // Margins inside page headers trip pdfmake 0.3.15, so header text is pushed down with newlines.
    // Keep a heading with what follows.
    pageBreakBefore: (node: { headlineLevel?: number; startPosition: { top: number } }, following: unknown[]) => !!node.headlineLevel && following.length === 0,
  };
  const out = await pdfMake.createPdf(doc).getBuffer();
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  return new Uint8Array((out as { buffer: ArrayBuffer }).buffer);
}

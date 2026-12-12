// Word (.docx) through the `docx` package (MIT). A submission manuscript gets the usual shape:
// a title page with the word count, a running header with surname / TITLE / page, chapters on
// new pages a third of the way down, double spacing and indented paragraphs.

import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  Footer,
  FootnoteReferenceRun,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";
import type { Manuscript, Run } from "./index";
import { PAGE_SIZES, plain, roundedWords } from "./index";

const TWIP = 1440; // per inch

/** Lumen's color names as Word fills. */
const FILL: Record<string, string> = { gray: "EDEDEB", brown: "F4EEEE", red: "FBE4E4", orange: "FBEDE0", yellow: "FBF3DB", green: "EDF3EC", blue: "E7F3F8", purple: "F4F0F7", pink: "F9F1F5" };

/** Header or footer text with {page} as the page number. */
function withPage(text: string, font: string): TextRun[] {
  return text.split("{page}").flatMap((part, i) => [...(i ? [new TextRun({ children: [PageNumber.CURRENT], font, size: 20 })] : []), ...(part ? [new TextRun({ text: part, font, size: 20 })] : [])]);
}

/** Footnotes for the document, numbered as they're met. */
type Footnotes = Record<number, { children: Paragraph[] }>;

function runs(rs: Run[], font: string, notes?: Footnotes): ParagraphChild[] {
  return rs.flatMap((r) => {
    const t = new TextRun({ text: r.text, font: r.code ? "Courier New" : (r.font ?? font), ...(r.size ? { size: Math.round(r.size * 2) } : {}), ...(r.b ? { bold: true } : {}), ...(r.i ? { italics: true } : {}), ...(r.u ? { underline: {} } : {}), ...(r.s ? { strike: true } : {}), ...(r.sup ? { superScript: true } : {}), ...(r.sub ? { subScript: true } : {}), ...(r.color ? { color: r.color.slice(1) } : {}), ...(r.bg ? { shading: { type: ShadingType.CLEAR, fill: r.bg.slice(1), color: "auto" } } : {}) });
    const out: ParagraphChild[] = [r.href ? new ExternalHyperlink({ link: r.href, children: [new TextRun({ text: r.text, style: "Hyperlink", font })] }) : t];
    if (r.note && notes) {
      const n = Object.keys(notes).length + 1;
      notes[n] = { children: [new Paragraph({ children: [new TextRun({ text: r.note, font, size: 20 })] })] };
      out.push(new FootnoteReferenceRun(n));
    }
    return out;
  });
}

function dataUrlBytes(src: string): { data: Uint8Array; type: "png" | "jpg" | "gif" } | undefined {
  const m = src.match(/^data:image\/(png|jpeg|jpg|gif);base64,(.+)$/);
  if (!m) return undefined;
  const bin = atob(m[2]!);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { data, type: m[1] === "png" ? "png" : m[1] === "gif" ? "gif" : "jpg" };
}

export async function toDocx(m: Manuscript): Promise<Uint8Array> {
  const o = m.options;
  const font = o.font === "mono" ? "Courier New" : "Times New Roman";
  const line = Math.round(240 * o.lineHeight);
  const size = PAGE_SIZES[o.page];
  // docx is given the upright sheet and turns it itself.
  const body: (Paragraph | Table | TableOfContents)[] = [];
  const notes: Footnotes = {};
  const surname = m.author.trim().split(/\s+/).pop() ?? "";
  const manuscript = o.titlePage && o.lineHeight >= 2;

  if (o.titlePage) {
    if (manuscript) {
      body.push(new Paragraph({ children: [new TextRun({ text: m.author, font })] }));
      body.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: roundedWords(m.words), font })] }));
    }
    body.push(new Paragraph({ spacing: { before: Math.round(size.h * TWIP * 0.3) }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: o.font === "mono" ? m.title.toUpperCase() : m.title, font, size: 32, bold: !manuscript })] }));
    if (m.author) body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240 }, children: [new TextRun({ text: manuscript ? `by ${m.author}` : m.author, font })] }));
    body.push(new Paragraph({ children: [new PageBreak()] }));
  }

  const screen: Record<string, Partial<IParagraphOptions>> = {
    scene: { spacing: { before: 240 } },
    action: { spacing: { before: 240 } },
    character: { indent: { left: Math.round(2.2 * TWIP) }, spacing: { before: 240 } },
    parenthetical: { indent: { left: Math.round(1.6 * TWIP), right: Math.round(2 * TWIP) } },
    dialogue: { indent: { left: Math.round(1 * TWIP), right: Math.round(1.5 * TWIP) } },
    transition: { alignment: AlignmentType.RIGHT, spacing: { before: 240 } },
  };

  for (const it of m.items) {
    switch (it.kind) {
      case "heading": {
        const heading = it.level === 1 ? HeadingLevel.HEADING_1 : it.level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
        const children: ParagraphChild[] = [];
        if (it.label && it.label !== it.text) children.push(new TextRun({ text: it.label, font, break: 0 }), new TextRun({ text: it.text, font, break: 1 }));
        else children.push(new TextRun({ text: it.text, font }));
        body.push(
          new Paragraph({
            heading,
            alignment: o.docTitles && !o.titlePage ? AlignmentType.LEFT : AlignmentType.CENTER,
            pageBreakBefore: it.pageBreak,
            // Chapters start a third of the way down the page in a manuscript.
            spacing: { before: it.pageBreak && manuscript ? Math.round(size.h * TWIP * 0.25) : 480, after: 360, line },
            children,
          }),
        );
        break;
      }
      case "subhead":
        body.push(new Paragraph({ heading: it.level === 2 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_4, spacing: { before: 240, after: 120, line }, children: runs(it.runs, font, notes) }));
        break;
      case "break":
        body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line }, children: [new TextRun({ text: it.text, font })] }));
        break;
      case "divider":
        body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line }, children: [new TextRun({ text: "", font })] }));
        break;
      case "pagebreak":
        body.push(new Paragraph({ children: [new PageBreak()] }));
        break;
      case "toc":
        // Word fills this in from the headings (it offers to when the file opens).
        body.push(new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-3" }));
        break;
      case "table": {
        if (!it.rows.length) break;
        const cols = Math.max(...it.rows.map((r) => r.cells.reduce((n, c) => n + (c.colspan ?? 1), 0)));
        body.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: it.rows.map(
              (r, ri) =>
                new TableRow({
                  tableHeader: ri < it.headerRows,
                  children: r.cells.map(
                    (c) =>
                      new TableCell({
                        ...(c.colspan ? { columnSpan: c.colspan } : {}),
                        ...(c.rowspan ? { rowSpan: c.rowspan } : {}),
                        width: { size: Math.round(100 / cols) * (c.colspan ?? 1), type: WidthType.PERCENTAGE },
                        ...(c.background && FILL[c.background.replace(/_background$/, "")] ? { shading: { type: ShadingType.CLEAR, fill: FILL[c.background.replace(/_background$/, "")]!, color: "auto" } } : {}),
                        margins: { top: 60, bottom: 60, left: 100, right: 100 },
                        children: [
                          new Paragraph({
                            alignment: c.align === "center" ? AlignmentType.CENTER : c.align === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT,
                            children: runs(ri < it.headerRows ? c.runs.map((x) => ({ ...x, b: true })) : c.runs, font, notes),
                          }),
                        ],
                      }),
                  ),
                }),
            ),
          }),
        );
        body.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
        break;
      }
      case "image": {
        const img = dataUrlBytes(it.src);
        if (img)
          body.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new ImageRun({ type: img.type, data: img.data, transformation: { width: 420, height: 280 } })],
            }),
          );
        if (it.caption) body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: it.caption, italics: true, font })] }));
        break;
      }
      case "screen": {
        const text = it.element === "parenthetical" && !it.text.startsWith("(") ? `(${it.text})` : it.text;
        const upper = it.element === "scene" || it.element === "character" || it.element === "transition";
        body.push(new Paragraph({ ...screen[it.element], children: [new TextRun({ text: upper ? text.toUpperCase() : text, font: "Courier New", size: 24 })] }));
        break;
      }
      case "para": {
        const base: IParagraphOptions = { spacing: { line, after: o.indent ? 0 : 160 } };
        if (it.style === "bullet") body.push(new Paragraph({ ...base, bullet: { level: Math.min(8, it.depth) }, children: runs(it.runs, font, notes) }));
        else if (it.style === "number") body.push(new Paragraph({ ...base, numbering: { reference: "numbers", level: Math.min(8, it.depth) }, children: runs(it.runs, font, notes) }));
        else if (it.style === "todo") body.push(new Paragraph({ ...base, indent: { left: 360 * (it.depth + 1) }, children: [new TextRun({ text: it.checked ? "☑ " : "☐ ", font }), ...runs(it.runs, font, notes)] }));
        else if (it.style === "quote") body.push(new Paragraph({ ...base, indent: { left: 720, right: 720 }, children: runs(it.runs.map((r) => ({ ...r, i: !r.i })), font, notes) }));
        else if (it.style === "code") body.push(new Paragraph({ ...base, children: plain(it.runs).split("\n").flatMap((l, i) => [new TextRun({ text: l, font: "Courier New", size: 20, break: i ? 1 : 0 })]) }));
        else body.push(new Paragraph({ ...base, ...(o.indent && !it.first ? { indent: { firstLine: 720 } } : {}), children: runs(it.runs, font, notes) }));
      }
    }
  }

  const headerText = manuscript ? `${surname} / ${m.title.toUpperCase().slice(0, 40)} / ` : "";
  const doc = new Document({
    creator: m.author || "Lumen",
    // Refreshes a table of contents when the document opens.
    features: { updateFields: m.items.some((i) => i.kind === "toc") },
    footnotes: notes,
    title: m.title,
    styles: {
      default: { document: { run: { font, size: o.font === "mono" ? 24 : 24 }, paragraph: { spacing: { line } } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: 32, bold: !manuscript } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: 28, bold: !manuscript } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font, size: 26, bold: true } },
      ],
    },
    numbering: {
      config: [
        {
          reference: "numbers",
          levels: Array.from({ length: 9 }, (_, level) => ({ level, format: LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } })),
        },
      ],
    },
    sections: [
      {
        properties: {
          titlePage: o.titlePage,
          page: {
            size: { width: Math.round(size.w * TWIP), height: Math.round(size.h * TWIP), ...(o.landscape ? { orientation: PageOrientation.LANDSCAPE } : {}) },
            margin: o.margins
              ? { top: Math.round(o.margins.top * TWIP), bottom: Math.round(o.margins.bottom * TWIP), left: Math.round(o.margins.left * TWIP), right: Math.round(o.margins.right * TWIP) }
              : o.page === "6x9"
                ? { top: 1080, bottom: 1080, left: 1080, right: 900 }
                : { top: TWIP, bottom: TWIP, left: TWIP, right: TWIP },
          },
        },
        ...(manuscript
          ? { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: headerText, font }), new TextRun({ children: [PageNumber.CURRENT], font })] })] }) } }
          : {
              ...(o.header ? { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: withPage(o.header, font) })] }) } } : {}),
              ...(o.footer || o.pageNumbers !== false
                ? {
                    footers: {
                      default: new Footer({
                        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: withPage(o.footer ? (o.pageNumbers && !o.footer.includes("{page}") ? `${o.footer}   {page}` : o.footer) : "{page}", font) })],
                      }),
                    },
                  }
                : {}),
            }),
        children: body,
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

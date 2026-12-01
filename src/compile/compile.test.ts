import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { createLumen } from "../client";
import { nodeDriver } from "../client/test-driver";
import { buildManuscript, numberWords, parseFountain, PRESETS, toDocx, toEpub, toFdx, toFountain, toHtml, toMarkdown, toPdf, toText, type CompileOptions, type PdfMakeLike, type PresetId } from "./index";
import { PDF_FONTS } from "./pdf";

const options = (id: PresetId, extra: Partial<CompileOptions> = {}): CompileOptions => ({ ...PRESETS.find((p) => p.id === id)!.options, title: "The Long Night", author: "Ada Writer", ...extra });

async function novel() {
  const lumen = createLumen(nodeDriver());
  await lumen.start();
  await lumen.continueSignedOut();
  const space = (await lumen.getSpace())!;
  const id = await lumen.writing.createProject(space.id, { title: "The Long Night", kind: "novel" });
  const b = (await lumen.writing.binder(id))!;
  const chapter1 = b.roots.draft!.children[0]!.children[0]!;
  const scene1 = chapter1.children[0]!.id;
  const scene2 = await lumen.writing.addDocument(chapter1.id, { title: "Second scene" });
  const chapter2 = await lumen.writing.addDocument(b.roots.draft!.children[0]!.id, { title: "The storm", folder: true });
  const scene3 = await lumen.writing.addDocument(chapter2, { title: "Third" });
  const cut = await lumen.writing.addDocument(chapter2, { title: "Cut scene" });
  await lumen.writeMarkdown(scene1, "It was a **dark** night.\n\nThe wind *howled*.");
  await lumen.writeMarkdown(scene2, "Morning came.");
  await lumen.writeMarkdown(scene3, "Rain on the glass.\n\n- one\n- two");
  await lumen.writeMarkdown(cut, "Nobody should read this.");
  await lumen.writing.setDetails(cut, { include: false });
  return { lumen, id };
}

describe("manuscript", () => {
  it("numbers chapters, separates scenes and leaves out what isn't included", async () => {
    const { lumen, id } = await novel();
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("manuscript"));
    const shape = m.items.map((i) => (i.kind === "heading" ? `h${i.level}:${i.text}${i.label ? `|${i.label}` : ""}${i.pageBreak ? "!" : ""}` : i.kind === "para" ? `p${i.first ? "*" : ""}` : i.kind));
    expect(shape).toEqual(["h1:Part One", "h2:Chapter One!", "p*", "p", "break", "p*", "h2:The storm|Chapter Two!", "p*", "p", "p"]);
    expect(m.words).toBe(16);
    expect(JSON.stringify(m.items)).not.toMatch(/Nobody/);
    expect(numberWords(42)).toBe("Forty-Two");
  });

  it("writes Markdown, text and HTML", async () => {
    const { lumen, id } = await novel();
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("blog", { docTitles: false, separator: "* * *", numbering: "words", titlePage: true }));
    const md = toMarkdown(m);
    expect(md).toMatch(/^# The Long Night/);
    expect(md).toMatch(/It was a \*\*dark\*\* night\./);
    expect(md).toMatch(/- one\n- two/);
    const txt = toText(m);
    expect(txt).toMatch(/THE LONG NIGHT\nby Ada Writer\n16 words/);
    const html = toHtml(m);
    expect(html).toMatch(/<strong>dark<\/strong>/);
    expect(html).toMatch(/<ul>\n<li>one<\/li>\n<li>two<\/li>\n<\/ul>/);
  });

  it("writes a valid-looking ePub", async () => {
    const { lumen, id } = await novel();
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("ebook"));
    const files = unzipSync(toEpub(m));
    const names = Object.keys(files);
    expect(names[0]).toBe("mimetype");
    expect(strFromU8(files.mimetype!)).toBe("application/epub+zip");
    expect(names).toEqual(expect.arrayContaining(["META-INF/container.xml", "OEBPS/content.opf", "OEBPS/nav.xhtml", "OEBPS/title.xhtml", "OEBPS/chapter-001.xhtml"]));
    expect(strFromU8(files["OEBPS/content.opf"]!)).toMatch(/<dc:creator>Ada Writer<\/dc:creator>/);
    expect(strFromU8(files["OEBPS/chapter-001.xhtml"]!)).toMatch(/<strong>dark<\/strong>/);
  });

  it("writes a Word document", async () => {
    const { lumen, id } = await novel();
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("manuscript"));
    const files = unzipSync(await toDocx(m));
    const doc = strFromU8(files["word/document.xml"]!);
    expect(doc).toMatch(/about 0 words|16 words/);
    expect(doc).toMatch(/Chapter One/);
    expect(doc).toMatch(/dark/);
    expect(Object.keys(files).some((n) => n.startsWith("word/header"))).toBe(true);
  });

  it("writes a PDF", async () => {
    const { lumen, id } = await novel();
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("paperback"));
    const pdfmake = (await import("pdfmake")).default as unknown as PdfMakeLike & { setFonts(f: unknown): void };
    pdfmake.setFonts(PDF_FONTS);
    const bytes = await toPdf(m, pdfmake);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
    // A submission manuscript: Letter, double-spaced, with the running header.
    const ms = await toPdf(buildManuscript((await lumen.writing.compileSource(id))!, options("manuscript")), pdfmake);
    expect(new TextDecoder().decode(ms.slice(0, 5))).toBe("%PDF-");
  });
});

describe("footnotes", () => {
  it("numbers footnotes in every writer and drops comments", async () => {
    const { lumen, id } = await novel();
    const src = (await lumen.writing.compileSource(id))!;
    // Put a footnote and a comment on the first scene's first paragraph.
    const first = [...src.blocks.values()].find((b) => b.type === "text" && JSON.stringify(b.properties.title).includes("dark"))!;
    first.properties.title = [
      { text: "It was a dark night", marks: [{ type: "footnote", value: "As in Bulwer-Lytton." }] },
      { text: ".", marks: [{ type: "comment", value: "Cliché?" }] },
    ];
    const m = buildManuscript(src, options("thesis"));
    expect(toMarkdown(m)).toMatch(/It was a dark night\[\^1\]\.[\s\S]*\[\^1\]: As in Bulwer-Lytton\./);
    expect(toMarkdown(m)).not.toMatch(/Cliché/);
    expect(toHtml(m)).toMatch(/<sup class="fn"><a href="#fn-1" id="ref-1">1<\/a><\/sup>/);
    expect(toText(m)).toMatch(/dark night\[1\]\.[\s\S]*NOTES[\s\S]*1\. As in Bulwer-Lytton\./);
    const files = unzipSync(await toDocx(m));
    expect(strFromU8(files["word/footnotes.xml"]!)).toMatch(/As in Bulwer-Lytton/);
    expect(strFromU8(files["word/document.xml"]!)).toMatch(/w:footnoteReference w:id="1"/);
    const pdfmake = (await import("pdfmake")).default as unknown as PdfMakeLike & { setFonts(f: unknown): void };
    pdfmake.setFonts(PDF_FONTS);
    expect((await toPdf(m, pdfmake)).length).toBeGreaterThan(1000);
  });
});

describe("screenplays", () => {
  it("writes Fountain and Final Draft from script text", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.createProject(space.id, { title: "Night Bus", kind: "screenplay" });
    const b = (await lumen.writing.binder(id))!;
    const scene = b.roots.draft!.children[0]!.children[0]!.id;
    await lumen.writeMarkdown(scene, "A bus idles in the rain.");
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("screenplay", { title: "Night Bus" }));
    // Plain text in a screenplay is action; acts don't print as headings.
    expect(m.items).toEqual([{ kind: "screen", element: "action", text: "A bus idles in the rain." }]);
    m.items.unshift({ kind: "screen", element: "scene", text: "ext. bus stop - night" }, { kind: "screen", element: "character", text: "Mara" }, { kind: "screen", element: "parenthetical", text: "quietly" }, { kind: "screen", element: "dialogue", text: "Last one." });
    const fountain = toFountain(m);
    expect(fountain).toBe("Title: Night Bus\nCredit: Written by\nAuthor: Ada Writer\n\nEXT. BUS STOP - NIGHT\n\n@MARA\n(quietly)\nLast one.\n\nA bus idles in the rain.\n");
    const fdx = toFdx(m);
    expect(fdx).toMatch(/<Paragraph Type="Scene Heading"><Text>ext. bus stop - night<\/Text><\/Paragraph>/);
    expect(fdx).toMatch(/<Paragraph Type="Parenthetical"><Text>\(quietly\)<\/Text><\/Paragraph>/);
  });
});

describe("fountain import", () => {
  const script = `Title: Night Bus
Author: Ada Writer

EXT. BUS STOP - NIGHT

Rain hammers a lone shelter.

MARA
(quietly)
Last one tonight.

CUT TO:

INT. BUS - CONTINUOUS

The driver doesn't look up.

@McGRATH
Fare.
`;

  it("reads scenes and their elements", () => {
    const s = parseFountain(script);
    expect(s).toMatchObject({ title: "Night Bus", author: "Ada Writer" });
    expect(s.scenes.map((x) => x.heading)).toEqual(["EXT. BUS STOP - NIGHT", "INT. BUS - CONTINUOUS"]);
    expect(s.scenes[0]!.lines).toEqual([
      { element: "action", text: "Rain hammers a lone shelter." },
      { element: "character", text: "MARA" },
      { element: "parenthetical", text: "quietly" },
      { element: "dialogue", text: "Last one tonight." },
      { element: "transition", text: "CUT TO:" },
    ]);
    expect(s.scenes[1]!.lines.slice(1)).toEqual([
      { element: "character", text: "McGRATH" },
      { element: "dialogue", text: "Fare." },
    ]);
  });

  it("imports a script as a screenplay project that compiles back to the same lines", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.importFountain(space.id, script);
    const b = (await lumen.writing.binder(id))!;
    expect(b.project).toMatchObject({ title: "Night Bus", meta: { kind: "screenplay" } });
    expect(b.roots.draft!.children[0]!.children.map((c) => c.title)).toEqual(["Ext. Bus Stop - Night", "Int. Bus - Continuous"]);
    const m = buildManuscript((await lumen.writing.compileSource(id))!, options("screenplay", { title: "Night Bus" }));
    const again = parseFountain(toFountain(m));
    expect(again.scenes.map((s) => s.lines.length)).toEqual([5, 3]);
  });
});

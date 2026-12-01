import { describe, expect, it } from "vitest";
import { createLumen } from "../client";
import { nodeDriver } from "../client/test-driver";
import { buildManuscript, PRESETS, toMarkdown } from "../compile";
import { citeInText, makeKey, parseBibtex, reference } from "./cite";

const BIB = `
% a comment
@article{smith2020,
  author  = {Smith, Jane and Doe, John},
  title   = {{Light} in the {Dark}: A Study},
  journal = "Journal of Night",
  year    = 2020,
  volume  = {12},
  number  = {3},
  pages   = {45--67},
  doi     = {10.1000/xyz}
}
@book{garcia2018, author = {Gabriel Garc{\\'i}a}, title = {Lamps and Harbours}, publisher = {Sea Press}, year = {2018}}
@string{foo = "bar"}
`;

describe("bibtex", () => {
  it("reads entries, names, braces and accents", () => {
    const [a, b] = parseBibtex(BIB);
    expect(a).toMatchObject({ key: "smith2020", kind: "article", authors: ["Smith, Jane", "Doe, John"], title: "Light in the Dark: A Study", container: "Journal of Night", year: "2020", volume: "12", issue: "3", pages: "45–67", doi: "10.1000/xyz" });
    expect(b).toMatchObject({ key: "garcia2018", kind: "book", authors: ["García, Gabriel"], publisher: "Sea Press" });
    expect(parseBibtex(BIB)).toHaveLength(2);
  });

  it("makes unique keys", () => {
    expect(makeKey({ authors: ["Smith, Jane"], year: "2020" }, new Set(["smith2020"]))).toBe("smith2020a");
  });
});

describe("styles", () => {
  const [article, book] = parseBibtex(BIB);
  it("cites in the text", () => {
    expect(citeInText(article, "apa", "50")).toBe("(Smith & Doe, 2020, p. 50)");
    expect(citeInText(article, "mla", "50")).toBe("(Smith and Doe 50)");
    expect(citeInText(book, "chicago")).toBe("(García 2018)");
    expect(citeInText(undefined, "apa")).toBe("(?)");
  });
  it("writes reference entries", () => {
    expect(reference(article!, "apa")).toBe("Smith, J., & Doe, J. (2020). Light in the Dark: A Study. *Journal of Night*, *12*(3), 45–67. https://doi.org/10.1000/xyz");
    expect(reference(book!, "mla")).toBe("García, Gabriel. *Lamps and Harbours.* Sea Press, 2018.");
  });
});

describe("citing in a project", () => {
  it("imports sources and compiles citations with a reference list", async () => {
    const lumen = createLumen(nodeDriver());
    await lumen.start();
    await lumen.continueSignedOut();
    const space = (await lumen.getSpace())!;
    const id = await lumen.writing.createProject(space.id, { title: "Thesis", kind: "nonfiction" });
    expect(await lumen.writing.importBibtex(id, BIB)).toBe(2);
    expect(await lumen.writing.importBibtex(id, BIB)).toBe(0);
    expect((await lumen.writing.sources(id)).map((s) => s.key)).toEqual(["garcia2018", "smith2020"]);

    const b = (await lumen.writing.binder(id))!;
    const section = b.roots.draft!.children[1]!.children[0]!.id; // Introduction › Background
    await lumen.writeMarkdown(section, "Lamps fail at night.");
    const blocks = await lumen.loadPageBlocks(section);
    const para = [...blocks.values()][0]!;
    await lumen.store.write([
      { table: "block", id: para.id, changes: [{ path: ["properties", "title"], value: [{ text: "Lamps fail at night " }, { text: "(Smith)", marks: [{ type: "cite", value: "smith2020|50" }] }, { text: "." }] }] },
    ]);
    const options = { ...PRESETS.find((p) => p.id === "thesis")!.options, title: "Thesis", author: "A", titlePage: false, chapterBreak: false };
    const md = toMarkdown(buildManuscript((await lumen.writing.compileSource(id))!, { ...options, citations: "apa" }));
    expect(md).toMatch(/Lamps fail at night \(Smith & Doe, 2020, p\. 50\)\./);
    expect(md).toMatch(/# References\n\nSmith, J\., & Doe, J\. \(2020\)\. Light in the Dark: A Study\. \*Journal of Night\*/);
    // García isn't cited, so isn't listed.
    expect(md).not.toMatch(/García/);
  });
});

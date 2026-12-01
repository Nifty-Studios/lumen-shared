// ePub 3: one XHTML file per top-level heading (chapter or part), a nav document for the table
// of contents, and the package file. `mimetype` goes first and uncompressed, as readers require.

import { strToU8, zipSync, type Zippable } from "fflate";
import { uuidv7 } from "../ids";
import type { Item, Manuscript } from "./index";
import { htmlItems, manuscriptCss } from "./text";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const page = (title: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>
`;

/** Images stored as data URLs become files in the book. */
function extractImages(items: Item[], files: Zippable, manifest: string[]): Item[] {
  let n = 0;
  return items.map((it) => {
    if (it.kind !== "image") return it;
    const m = it.src.match(/^data:(image\/(png|jpeg|jpg|gif|webp|svg\+xml));base64,(.+)$/);
    if (!m) return it;
    const ext = m[2] === "jpeg" ? "jpg" : m[2] === "svg+xml" ? "svg" : m[2]!;
    const name = `images/image-${++n}.${ext}`;
    const bin = atob(m[3]!);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    files[`OEBPS/${name}`] = bytes;
    manifest.push(`<item id="img${n}" href="${name}" media-type="${m[1]}"/>`);
    return { ...it, src: name };
  });
}

export function toEpub(m: Manuscript, now = new Date()): Uint8Array {
  const id = `urn:uuid:${uuidv7()}`;
  const files: Zippable = {};
  const manifest: string[] = [];
  const items = extractImages(m.items, files, manifest);

  // Split into chapters at the top heading level present.
  const top = Math.min(3, ...items.filter((i) => i.kind === "heading").map((i) => (i as { level: number }).level));
  const chapters: { title: string; items: Item[] }[] = [];
  for (const it of items) {
    if (it.kind === "heading" && it.level === top) chapters.push({ title: it.label && it.label !== it.text ? `${it.label}: ${it.text}` : it.text, items: [] });
    else if (!chapters.length) chapters.push({ title: m.title, items: [] });
    chapters[chapters.length - 1]!.items.push(it);
  }

  const spine: string[] = [];
  const nav: string[] = [];
  if (m.options.titlePage) {
    files["OEBPS/title.xhtml"] = strToU8(page(m.title, `<section class="title-page" epub:type="titlepage"><h1>${esc(m.title)}</h1>${m.author ? `<p class="first">${esc(m.author)}</p>` : ""}</section>`));
    manifest.push('<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>');
    spine.push('<itemref idref="title"/>');
  }
  chapters.forEach((c, i) => {
    const name = `chapter-${String(i + 1).padStart(3, "0")}.xhtml`;
    files[`OEBPS/${name}`] = strToU8(page(c.title, htmlItems(c.items, 0, true)));
    manifest.push(`<item id="c${i + 1}" href="${name}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="c${i + 1}"/>`);
    nav.push(`<li><a href="${name}">${esc(c.title)}</a></li>`);
  });

  files["OEBPS/nav.xhtml"] = strToU8(page("Contents", `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${nav.join("")}</ol></nav>`));
  files["OEBPS/style.css"] = strToU8(manuscriptCss(m).replace(/body\{[^}]*\}/, (b) => b.replace(/max-width:[^;]+;|margin:[^;]+;/g, "")));
  const modified = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  files["OEBPS/content.opf"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${id}</dc:identifier>
    <dc:title>${esc(m.title)}</dc:title>
    ${m.author ? `<dc:creator>${esc(m.author)}</dc:creator>` : ""}
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
    ${manifest.join("\n    ")}
  </manifest>
  <spine>
    ${spine.join("\n    ")}
  </spine>
</package>
`);
  return zipSync({
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`),
    ...files,
  });
}

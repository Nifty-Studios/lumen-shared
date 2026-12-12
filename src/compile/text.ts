// Text-shaped writers: Markdown, plain text, a standalone HTML page, Fountain and Final Draft.

import type { Item, Manuscript, Run, ScreenElement } from "./index";
import { Notes, plain, roundedWords } from "./index";

const mdEscape = (s: string) => s.replace(/([\\`*_[\]#<>])/g, "\\$1");

function mdRuns(runs: Run[], notes?: Notes): string {
  return runs
    .map((r) => {
      const mark = r.note && notes ? `[^${notes.add(r.note)}]` : "";
      return mdRun(r) + mark;
    })
    .join("");
}

function mdRun(r: Run): string {
  if (!r.text) return "";
  if (r.code) return "`" + r.text.replace(/`/g, "ˋ") + "`";
  // Marks wrap the words, not the spaces around them.
  const [, lead, body, trail] = r.text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  if (!body) return r.text;
  let t = mdEscape(body);
  if (r.b) t = `**${t}**`;
  if (r.i) t = `*${t}*`;
  if (r.s) t = `~~${t}~~`;
  if (r.href) t = `[${t}](${r.href})`;
  return lead + t + trail;
}

export function toMarkdown(m: Manuscript): string {
  const out: string[] = [];
  const notes = new Notes();
  if (m.options.titlePage) out.push(`# ${m.title}`, ...(m.author ? ["", `*${m.author}*`] : []), "");
  const top = m.options.titlePage ? 1 : 0;
  let list = false;
  for (const it of m.items) {
    const isList = it.kind === "para" && (it.style === "bullet" || it.style === "number" || it.style === "todo");
    if (list && !isList) out.push("");
    list = isList;
    switch (it.kind) {
      case "heading": {
        const hashes = "#".repeat(Math.min(6, it.level + top));
        if (it.label && it.label !== it.text) out.push(`${hashes} ${it.label}: ${mdEscape(it.text)}`, "");
        else out.push(`${hashes} ${mdEscape(it.text)}`, "");
        break;
      }
      case "subhead":
        out.push(`${"#".repeat(Math.min(6, it.level + 1 + top))} ${mdRuns(it.runs, notes)}`, "");
        break;
      case "break":
        out.push(`<p align="center">${it.text}</p>`, "");
        break;
      case "divider":
        out.push("---", "");
        break;
      case "image":
        out.push(`![${it.caption}](${it.src})`, "");
        break;
      case "screen":
        out.push(it.element === "scene" || it.element === "character" || it.element === "transition" ? `**${mdEscape(it.text.toUpperCase())}**` : mdEscape(it.text), "");
        break;
      case "para": {
        const pad = "  ".repeat(it.depth);
        if (it.style === "bullet") out.push(`${pad}- ${mdRuns(it.runs, notes)}`);
        else if (it.style === "number") out.push(`${pad}${it.n ?? 1}. ${mdRuns(it.runs, notes)}`);
        else if (it.style === "todo") out.push(`${pad}- [${it.checked ? "x" : " "}] ${mdRuns(it.runs, notes)}`);
        else if (it.style === "quote") out.push(`> ${mdRuns(it.runs, notes)}`, "");
        else if (it.style === "code") out.push("```", plain(it.runs), "```", "");
        else out.push(mdRuns(it.runs, notes), "");
      }
    }
  }
  if (notes.list.length) out.push("", ...notes.list.map((n, i) => `[^${i + 1}]: ${n}`));
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function toText(m: Manuscript): string {
  const out: string[] = [];
  const notes = new Notes();
  const txt = (runs: Run[]) => runs.map((r) => r.text + (r.note ? `[${notes.add(r.note)}]` : "")).join("");
  if (m.options.titlePage) out.push(m.title.toUpperCase(), ...(m.author ? [`by ${m.author}`] : []), roundedWords(m.words), "", "");
  for (const it of m.items) {
    if (it.kind === "heading") out.push("", ...(it.label && it.label !== it.text ? [it.label.toUpperCase()] : []), it.text.toUpperCase(), "");
    else if (it.kind === "subhead") out.push(txt(it.runs), "");
    else if (it.kind === "break") out.push(it.text.padStart(Math.floor((60 + it.text.length) / 2)), "");
    else if (it.kind === "divider") out.push("", "");
    else if (it.kind === "image") out.push(`[${it.caption || "Image"}]`, "");
    else if (it.kind === "screen") out.push(screenLine(it.element, it.text), "");
    else if (it.kind === "para") {
      const pad = "  ".repeat(it.depth);
      const lead = it.style === "bullet" ? "- " : it.style === "number" ? `${it.n ?? 1}. ` : it.style === "todo" ? (it.checked ? "[x] " : "[ ] ") : "";
      out.push(pad + lead + (m.options.indent && !it.first && it.style === "p" ? "    " : "") + txt(it.runs), ...(lead ? [] : [""]));
    }
  }
  if (notes.list.length) out.push("", "NOTES", "", ...notes.list.map((n, i) => `${i + 1}. ${n}`));
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function screenLine(e: ScreenElement, text: string) {
  if (e === "scene" || e === "transition") return text.toUpperCase();
  if (e === "character") return " ".repeat(20) + text.toUpperCase();
  if (e === "parenthetical") return " ".repeat(15) + (text.startsWith("(") ? text : `(${text})`);
  if (e === "dialogue") return " ".repeat(10) + text;
  return text;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function htmlRuns(runs: Run[], notes?: Notes): string {
  return runs
    .map((r) => {
      const n = r.note && notes ? notes.add(r.note) : 0;
      const sup = n ? `<sup class="fn"><a href="#fn-${n}" id="ref-${n}">${n}</a></sup>` : "";
      let t = esc(r.text);
      if (r.code) t = `<code>${t}</code>`;
      if (r.b) t = `<strong>${t}</strong>`;
      if (r.i) t = `<em>${t}</em>`;
      if (r.u) t = `<u>${t}</u>`;
      if (r.s) t = `<s>${t}</s>`;
      if (r.sup) t = `<sup>${t}</sup>`;
      else if (r.sub) t = `<sub>${t}</sub>`;
      if (r.color || r.bg) t = `<span style="${r.color ? `color:${r.color};` : ""}${r.bg ? `background:${r.bg};` : ""}">${t}</span>`;
      if (r.href && /^(https?:|mailto:)/i.test(r.href)) t = `<a href="${esc(r.href)}">${t}</a>`;
      return t + sup;
    })
    .join("");
}

/** The items as HTML body markup (used by the HTML page and the ePub chapters). */
export function htmlItems(items: Item[], titleOffset = 0, xhtml = false): string {
  const out: string[] = [];
  const notes = new Notes();
  const open: string[] = [];
  const closeLists = (depth = -1) => {
    while (open.length > depth + 1) out.push(`</${open.pop()}>`);
  };
  const br = xhtml ? "<br/>" : "<br>";
  for (const it of items) {
    if (it.kind === "para" && (it.style === "bullet" || it.style === "number" || it.style === "todo")) {
      const tag = it.style === "number" ? "ol" : "ul";
      while (open.length > it.depth + 1) out.push(`</${open.pop()}>`);
      if (open.length === it.depth + 1 && open[it.depth] !== tag) out.push(`</${open.pop()}>`);
      while (open.length < it.depth + 1) {
        out.push(`<${tag}${it.style === "todo" ? ' class="todo"' : ""}>`);
        open.push(tag);
      }
      const box = it.style === "todo" ? (it.checked ? "&#9745; " : "&#9744; ") : "";
      out.push(`<li>${box}${htmlRuns(it.runs, notes)}</li>`);
      continue;
    }
    closeLists();
    switch (it.kind) {
      case "heading": {
        const h = Math.min(6, it.level + titleOffset);
        out.push(`<h${h}${it.pageBreak ? ' class="page"' : ""}>${it.label && it.label !== it.text ? `<span class="label">${esc(it.label)}</span>${br}` : ""}${esc(it.text)}</h${h}>`);
        break;
      }
      case "subhead":
        out.push(`<h${Math.min(6, it.level + 1 + titleOffset)}>${htmlRuns(it.runs, notes)}</h${Math.min(6, it.level + 1 + titleOffset)}>`);
        break;
      case "break":
        out.push(`<p class="break">${esc(it.text)}</p>`);
        break;
      case "divider":
        out.push(xhtml ? "<hr/>" : "<hr>");
        break;
      case "image":
        out.push(`<figure><img src="${esc(it.src)}" alt="${esc(it.caption)}"${xhtml ? "/" : ""}>${it.caption ? `<figcaption>${esc(it.caption)}</figcaption>` : ""}</figure>`);
        break;
      case "screen":
        out.push(`<p class="sp-${it.element}">${esc(it.element === "parenthetical" && !it.text.startsWith("(") ? `(${it.text})` : it.text)}</p>`);
        break;
      case "para":
        if (it.style === "quote") out.push(`<blockquote><p>${htmlRuns(it.runs, notes)}</p></blockquote>`);
        else if (it.style === "code") out.push(`<pre><code>${esc(plain(it.runs))}</code></pre>`);
        else out.push(`<p${it.first ? ' class="first"' : ""}>${htmlRuns(it.runs, notes)}</p>`);
    }
  }
  closeLists();
  if (notes.list.length)
    out.push(
      `<section class="notes"${xhtml ? ' epub:type="footnotes"' : ""}><ol>${notes.list.map((n, i) => `<li id="fn-${i + 1}"${xhtml ? ' epub:type="footnote"' : ""}>${esc(n)} <a href="#ref-${i + 1}">&#8617;</a></li>`).join("")}</ol></section>`,
    );
  return out.join("\n");
}

export function manuscriptCss(m: Manuscript): string {
  const o = m.options;
  const font = o.font === "mono" ? '"Courier Prime", "Courier New", Courier, monospace' : 'Georgia, "Times New Roman", Times, serif';
  return `body{font-family:${font};line-height:${Math.max(1.3, o.lineHeight)};max-width:38em;margin:3em auto;padding:0 1.2em;color:#222;font-size:1.05em}
h1,h2,h3{font-weight:normal;text-align:center;margin:2.4em 0 1.2em;line-height:1.3}
h1{font-size:1.7em}h2{font-size:1.35em}h3{font-size:1.15em}
h1 .label,h2 .label{display:block;font-size:.7em;letter-spacing:.12em;text-transform:uppercase;opacity:.75}
p{margin:0${o.indent ? ";text-indent:1.5em" : " 0 .9em"}}
p.first,p.break,blockquote p{text-indent:0}
p.break{text-align:center;margin:1.4em 0}
blockquote{margin:1em 2em;font-style:italic}
figure{margin:1.5em 0;text-align:center}img{max-width:100%}figcaption{font-size:.85em;opacity:.7}
ul.todo{list-style:none;padding-left:1em}
.title-page{text-align:center;margin:30vh 0 20vh}.title-page h1{margin:0 0 .4em;font-size:2.2em}
p.sp-scene{text-transform:uppercase;font-weight:bold;margin-top:1.5em}
p.sp-character{text-transform:uppercase;margin:1em 0 0 37%}
p.sp-parenthetical{margin-left:30%}
p.sp-dialogue{margin:0 20% 0 22%}
p.sp-transition{text-transform:uppercase;text-align:right}
p[class^="sp-"]{text-indent:0}
sup.fn a{text-decoration:none}section.notes{margin-top:3em;font-size:.85em;opacity:.85}
@media print{h1.page,h2.page{page-break-before:always}}`;
}

export function toHtml(m: Manuscript): string {
  const title = m.options.titlePage ? `<section class="title-page"><h1>${esc(m.title)}</h1>${m.author ? `<p class="first">${esc(m.author)}</p>` : ""}</section>\n` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title)}</title>
<style>${manuscriptCss(m)}</style>
</head>
<body>
${title}${htmlItems(m.items)}
</body>
</html>
`;
}

// ---- screenplays --------------------------------------------------------------------------

/** Fountain (fountain.io): plain text that screenwriting apps read. */
export function toFountain(m: Manuscript): string {
  const out: string[] = [];
  if (m.options.titlePage) out.push(`Title: ${m.title}`, ...(m.author ? ["Credit: Written by", `Author: ${m.author}`] : []), "", "");
  for (const it of m.items) {
    if (it.kind === "screen") {
      const t = it.text.trim();
      if (!t) continue;
      if (it.element === "scene") out.push(/^(INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]/i.test(t) ? t.toUpperCase() : `.${t.toUpperCase()}`, "");
      else if (it.element === "character") out.push(/[a-z]/.test(t) ? `@${t.toUpperCase()}` : t);
      else if (it.element === "parenthetical") out.push(t.startsWith("(") ? t : `(${t})`);
      else if (it.element === "dialogue") out.push(t, "");
      else if (it.element === "transition") out.push(/TO:$/.test(t.toUpperCase()) ? t.toUpperCase() : `> ${t.toUpperCase()}`, "");
      // Action that looks like a scene heading or a character is forced to stay action.
      else out.push(/^(INT|EXT)[. ]/i.test(t) || (t === t.toUpperCase() && /[A-Z]/.test(t)) ? `!${t}` : t, "");
    } else if (it.kind === "heading") out.push(`${"#".repeat(it.level)} ${it.text}`, "");
    else if (it.kind === "para" || it.kind === "subhead") {
      const t = it.runs.map((r) => r.text + (r.note ? ` [[${r.note}]]` : "")).join("").trim();
      if (t) out.push(t, "");
    } else if (it.kind === "break" || it.kind === "divider") out.push("===", "");
  }
  // Dialogue blocks must not have a blank line between character, parenthetical and dialogue.
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FDX_TYPE: Record<string, string> = {
  scene: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
};

/** Final Draft's XML format (.fdx). */
export function toFdx(m: Manuscript): string {
  const paras: string[] = [];
  const p = (type: string, text: string) => paras.push(`    <Paragraph Type="${type}"><Text>${xml(text)}</Text></Paragraph>`);
  for (const it of m.items) {
    if (it.kind === "screen") p(FDX_TYPE[it.element]!, it.element === "parenthetical" && !it.text.startsWith("(") ? `(${it.text})` : it.text);
    else if (it.kind === "para" || it.kind === "subhead") p("Action", plain(it.runs));
    else if (it.kind === "heading") p("Action", it.text.toUpperCase());
  }
  const title = m.options.titlePage
    ? `  <TitlePage>
    <Content>
      <Paragraph Alignment="Center" Type="Action"><Text>${xml(m.title.toUpperCase())}</Text></Paragraph>
      <Paragraph Alignment="Center" Type="Action"><Text>Written by</Text></Paragraph>
      <Paragraph Alignment="Center" Type="Action"><Text>${xml(m.author)}</Text></Paragraph>
    </Content>
  </TitlePage>
`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${paras.join("\n")}
  </Content>
${title}</FinalDraft>
`;
}

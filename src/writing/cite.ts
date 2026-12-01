// Citations for non-fiction: sources (books, articles, web pages), read from BibTeX or typed in,
// cited in the text, and formatted at compile in APA, MLA or Chicago (author-date) with the
// reference list at the end. Pure functions.

export type SourceKind = "book" | "article" | "chapter" | "web" | "thesis" | "report" | "other";
export type CiteStyle = "apa" | "mla" | "chicago";

export interface Source {
  /** The citation key, e.g. "smith2020". */
  key: string;
  kind: SourceKind;
  /** "Last, First" each. */
  authors: string[];
  title: string;
  year: string;
  /** Journal, book (for a chapter) or website name. */
  container: string;
  publisher: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  doi: string;
}

export const CITE_STYLES: { id: CiteStyle; name: string; heading: string }[] = [
  { id: "apa", name: "APA (7th)", heading: "References" },
  { id: "mla", name: "MLA (9th)", heading: "Works Cited" },
  { id: "chicago", name: "Chicago (author-date)", heading: "References" },
];

export const emptySource = (key = ""): Source => ({ key, kind: "book", authors: [], title: "", year: "", container: "", publisher: "", volume: "", issue: "", pages: "", url: "", doi: "" });

// ---- BibTeX ---------------------------------------------------------------------------------

const KIND: Record<string, SourceKind> = {
  book: "book",
  article: "article",
  incollection: "chapter",
  inbook: "chapter",
  inproceedings: "chapter",
  online: "web",
  misc: "other",
  phdthesis: "thesis",
  mastersthesis: "thesis",
  techreport: "report",
  report: "report",
};

/** Strips BibTeX braces and the common accent escapes. */
function clean(v: string): string {
  return v
    .replace(/\\&/g, "&")
    .replace(/\\'\{?(\w)\}?/g, "$1́")
    .replace(/\\`\{?(\w)\}?/g, "$1̀")
    .replace(/\\"\{?(\w)\}?/g, "$1̈")
    .replace(/\\~\{?(\w)\}?/g, "$1̃")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC");
}

/** "Smith, Jane and John Doe" → ["Smith, Jane", "Doe, John"]. */
function authorsOf(v: string): string[] {
  return clean(v)
    .split(/\s+and\s+/i)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((a) => {
      if (a.includes(",")) return a;
      const parts = a.split(" ");
      return parts.length > 1 ? `${parts.pop()}, ${parts.join(" ")}` : a;
    });
}

/** Every entry in a .bib file. Unknown fields are ignored; comments and @string are skipped. */
export function parseBibtex(text: string): Source[] {
  const out: Source[] = [];
  const re = /@(\w+)\s*\{\s*([^,\s]+)\s*,/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const type = m[1]!.toLowerCase();
    if (type === "comment" || type === "string" || type === "preamble") continue;
    // The body runs to the brace that closes this entry.
    let depth = 1;
    let i = re.lastIndex;
    for (; i < text.length && depth > 0; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
    const body = text.slice(re.lastIndex, i - 1);
    re.lastIndex = i;
    const fields: Record<string, string> = {};
    const fre = /(\w+)\s*=\s*/g;
    for (let f = fre.exec(body); f; f = fre.exec(body)) {
      let j = fre.lastIndex;
      let value = "";
      if (body[j] === "{") {
        let d = 0;
        const start = j;
        for (; j < body.length; j++) {
          if (body[j] === "{") d++;
          else if (body[j] === "}" && --d === 0) break;
        }
        value = body.slice(start + 1, j);
        j++;
      } else if (body[j] === '"') {
        const end = body.indexOf('"', j + 1);
        value = body.slice(j + 1, end < 0 ? undefined : end);
        j = end < 0 ? body.length : end + 1;
      } else {
        const end = body.slice(j).search(/[,\n]/);
        value = body.slice(j, end < 0 ? undefined : j + end);
        j = end < 0 ? body.length : j + end;
      }
      fields[f[1]!.toLowerCase()] = value;
      fre.lastIndex = j;
    }
    out.push({
      key: m[2]!,
      kind: KIND[type] ?? "other",
      authors: authorsOf(fields.author ?? fields.editor ?? ""),
      title: clean(fields.title ?? ""),
      year: clean(fields.year ?? fields.date ?? "").slice(0, 4),
      container: clean(fields.journal ?? fields.journaltitle ?? fields.booktitle ?? fields.howpublished ?? fields.organization ?? ""),
      publisher: clean(fields.publisher ?? fields.school ?? fields.institution ?? ""),
      volume: clean(fields.volume ?? ""),
      issue: clean(fields.number ?? fields.issue ?? ""),
      pages: clean(fields.pages ?? "").replace(/-+/g, "–"),
      url: clean(fields.url ?? ""),
      doi: clean(fields.doi ?? ""),
    });
  }
  return out;
}

/** A key for a new source: first author's surname and the year, made unique. */
export function makeKey(s: Pick<Source, "authors" | "year">, taken: Set<string>): string {
  const base = ((s.authors[0] ?? "source").split(",")[0] ?? "source").toLowerCase().replace(/[^a-z0-9]/g, "") + (s.year || "");
  let key = base || "source";
  for (let n = 0; taken.has(key); n++) key = base + String.fromCharCode(97 + n);
  return key;
}

// ---- formatting ---------------------------------------------------------------------------------

const surname = (a: string) => a.split(",")[0]!.trim();
const given = (a: string) => (a.split(",")[1] ?? "").trim();
const initials = (a: string) =>
  given(a)
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((p) => `${p[0]!.toUpperCase()}.`)
    .join(" ");

/** The in-text citation: "(Smith & Doe, 2020, p. 4)", "(Smith and Doe 4)", "(Smith and Doe 2020, 4)". */
export function citeInText(s: Source | undefined, style: CiteStyle, page = ""): string {
  if (!s) return "(?)";
  const names = s.authors.map(surname);
  const who =
    names.length === 0
      ? s.title.split(" ").slice(0, 3).join(" ")
      : names.length === 1
        ? names[0]!
        : names.length === 2
          ? style === "apa"
            ? `${names[0]} & ${names[1]}`
            : `${names[0]} and ${names[1]}`
          : `${names[0]} et al.`;
  const year = s.year || "n.d.";
  if (style === "apa") return `(${who}, ${year}${page ? `, p. ${page}` : ""})`;
  if (style === "mla") return `(${who}${page ? ` ${page}` : ""})`;
  return `(${who} ${year}${page ? `, ${page}` : ""})`;
}

const end = (s: string) => (s && !/[.?!]$/.test(s) ? `${s}.` : s);

/** One reference-list entry. Italics are marked with *asterisks* (writers turn them into italics). */
export function reference(s: Source, style: CiteStyle): string {
  const a = s.authors;
  const year = s.year || "n.d.";
  const link = s.doi ? `https://doi.org/${s.doi.replace(/^https?:\/\/doi\.org\//, "")}` : s.url;
  const vol = [s.volume, s.issue ? `(${s.issue})` : ""].join("");
  if (style === "apa") {
    const names =
      a.length === 0 ? "" : a.length === 1 ? `${surname(a[0]!)}, ${initials(a[0]!)}` : `${a.slice(0, -1).map((x) => `${surname(x)}, ${initials(x)}`).join(", ")}, & ${surname(a.at(-1)!)}, ${initials(a.at(-1)!)}`;
    const head = names ? `${names} (${year}). ` : "";
    if (s.kind === "article") return `${head}${end(s.title)} *${s.container}*${vol ? `, *${s.volume}*${s.issue ? `(${s.issue})` : ""}` : ""}${s.pages ? `, ${s.pages}` : ""}.${link ? ` ${link}` : ""}`;
    if (s.kind === "chapter") return `${head}${end(s.title)} In *${s.container}*${s.pages ? ` (pp. ${s.pages})` : ""}. ${end(s.publisher)}${link ? ` ${link}` : ""}`;
    if (s.kind === "web") return `${head}*${s.title}*. ${end(s.container)}${link ? ` ${link}` : ""}`;
    return `${head}*${end(s.title)}* ${end(s.publisher)}${link ? ` ${link}` : ""}`.trim();
  }
  const first = a[0] ? `${surname(a[0])}, ${given(a[0])}` : "";
  const names = a.length === 0 ? "" : a.length === 1 ? first : a.length === 2 ? `${first}, and ${given(a[1]!)} ${surname(a[1]!)}` : `${first}, et al.`;
  if (style === "mla") {
    const head = names ? `${end(names)} ` : "";
    if (s.kind === "article") return `${head}"${end(s.title)}" *${s.container}*${s.volume ? `, vol. ${s.volume}` : ""}${s.issue ? `, no. ${s.issue}` : ""}, ${year}${s.pages ? `, pp. ${s.pages}` : ""}.`;
    if (s.kind === "chapter") return `${head}"${end(s.title)}" *${s.container}*, ${s.publisher ? `${s.publisher}, ` : ""}${year}${s.pages ? `, pp. ${s.pages}` : ""}.`;
    if (s.kind === "web") return `${head}"${end(s.title)}" *${s.container}*, ${year}${link ? `, ${link.replace(/^https?:\/\//, "")}` : ""}.`;
    return `${head}*${end(s.title)}* ${s.publisher ? `${s.publisher}, ` : ""}${year}.`;
  }
  // Chicago author-date.
  const head = names ? `${end(names)} ${year}. ` : `${year}. `;
  if (s.kind === "article") return `${head}"${end(s.title)}" *${s.container}*${s.volume ? ` ${s.volume}` : ""}${s.issue ? ` (${s.issue})` : ""}${s.pages ? `: ${s.pages}` : ""}.${link ? ` ${link}.` : ""}`;
  if (s.kind === "chapter") return `${head}"${end(s.title)}" In *${s.container}*${s.pages ? `, ${s.pages}` : ""}. ${end(s.publisher)}`;
  return `${head}*${end(s.title)}* ${end(s.publisher)}${link ? ` ${link}.` : ""}`.trim();
}

/** Sort order of a reference list: by first author, then year. */
export const byAuthor = (a: Source, b: Source) => (a.authors[0] ?? a.title).localeCompare(b.authors[0] ?? b.title) || a.year.localeCompare(b.year);

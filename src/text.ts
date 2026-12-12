import type { RichText } from "./model";

export const plainText = (rt: RichText | null | undefined): string => (rt ?? []).map((s) => s.text).join("");

export const richText = (text: string): RichText => (text ? [{ text }] : []);

/**
 * Text indexed by the block_fts table. Derived locally on every device and never
 * synced, so recompute it whenever a block's properties change.
 */
export function deriveSearchText(properties: { title?: RichText; caption?: RichText } | null | undefined): string {
  if (!properties) return "";
  return [plainText(properties.title), plainText(properties.caption)].filter(Boolean).join("\n");
}

/**
 * A readable title from a file's name: no extension, underscores as spaces, and no download
 * site's name in front ("_OceanofPDF.com_Master_Chess.pdf" → "Master Chess").
 */
export function titleFromFileName(name: string): string {
  const title = name
    .replace(/\.[^.\s]{1,5}$/, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:www\.)?[a-z0-9-]+\.(?:com|org|net|io|me|info|to|cc|co)\b[\s.\-–—|]*/i, "")
    .trim();
  return title || name.replace(/\.[^.\s]{1,5}$/, "") || name;
}

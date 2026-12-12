// Page layout, page sizes and the editor's colours as printed: small and free of the writers, so
// the phone's document editor (a webview) can use them without loading the exporters.

export type PageSize = "a4" | "letter" | "legal" | "a5" | "6x9";

/** The editor's color names as printed ink and highlighter (the same shades BlockNote shows on light paper). */
export const INK: Record<string, string> = { gray: "#787774", brown: "#64473a", red: "#d44c47", orange: "#cb6d1a", yellow: "#c19a00", green: "#448361", blue: "#337ea9", purple: "#9065b0", pink: "#c14c8a" };
export const HIGHLIGHT: Record<string, string> = { gray: "#ebeced", brown: "#e9e5e3", red: "#fbe4e4", orange: "#f6e9d9", yellow: "#fbf3db", green: "#ddedea", blue: "#ddebf1", purple: "#eae4f2", pink: "#f4dfeb" };

/** Page layout as stored on a page (format.layout), for the editor's page view and exports. */
export interface PageLayout {
  size: PageSize;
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

/** Page sizes in inches. */
export const PAGE_SIZES: Record<PageSize, { w: number; h: number; name: string }> = {
  a4: { w: 8.27, h: 11.69, name: "A4" },
  letter: { w: 8.5, h: 11, name: "Letter" },
  legal: { w: 8.5, h: 14, name: "Legal" },
  a5: { w: 5.83, h: 8.27, name: "A5" },
  "6x9": { w: 6, h: 9, name: "6 × 9 in" },
};

/** A page's sheet in inches, turned when it's landscape. */
export function sheetOf(page: PageSize, landscape?: boolean): { w: number; h: number; name: string } {
  const s = PAGE_SIZES[page] ?? PAGE_SIZES.a4;
  return landscape ? { ...s, w: s.h, h: s.w } : s;
}

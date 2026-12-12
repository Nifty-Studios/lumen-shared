// Copies a curated set of Lucide icons (ISC license) into src/icons/data.ts as plain SVG
// node data, so every app (desktop, the mobile editor webview, native mobile) renders the
// same outline icons without a runtime icon dependency. Run: node scripts/build-icons.mjs

import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const iconsDir = join(dirname(require.resolve("lucide/package.json")), "dist/esm/icons");

/** App chrome, slash menu, settings, weather. */
const UI = [
  "search", "castle", "building", "plus", "trash", "settings", "chevron-right", "chevron-down", "ellipsis", "x", "check",
  "sun", "moon", "monitor", "download", "upload", "rotate-ccw", "file-text", "file", "map-pin",
  "locate-fixed", "palette", "package", "archive-restore", "cloud", "cloud-sun", "cloud-moon", "cloud-rain",
  "cloud-drizzle", "cloud-snow", "cloud-lightning", "cloud-fog", "cloudy", "sunrise", "sunset", "wind",
  "snowflake", "droplets", "info", "triangle-alert", "circle-check", "lightbulb", "sparkles",
  "wand-sparkles", "sliders-horizontal", "panel-left", "pilcrow", "heading-1", "heading-2", "heading-3",
  "list", "list-ordered", "list-checks", "list-collapse", "text-quote", "code-xml", "separator-horizontal",
  "image", "message-square-text", "file-down", "file-up", "file-archive", "import", "refresh-cw",
  "cloud-off", "loader-circle", "smartphone", "moon-star", "sun-moon", "volume-2", "volume-x", "clock",
  "calendar", "grip-vertical", "external-link", "notebook-text", "sprout", "mountain", "hourglass",
  "house", "folder", "book-open", "bookmark", "pin", "star", "flame", "heart", "arrow-left", "copy",
  "eye", "eye-off", "keyboard", "type", "rainbow", "waves-horizontal", "corner-down-left", "clock-arrow-left",
  "chevrons-up-down", "chevrons-down-up", "play", "pause", "gauge", "user-plus", "share-2", "log-in", "log-out", "pencil", "circle-user", "user-round",
  "wifi", "wifi-off", "users", "mail", "lock", "crown", "link", "layers",
  "minus", "square", "arrow-up", "square-pen", "key-round", "message-circle", "circle-stop",
  "bell", "bell-off", "user-check", "user-x", "user-minus", "spell-check", "book-a", "pipette",
  "check-check", "party-popper", "gift", "inbox",
  // calendar
  "cake", "cake-slice", "balloon", "chevron-left", "calendar-days", "calendar-plus", "calendar-heart", "calendar-clock",
  "bell-ring", "repeat", "egg", "ghost", "tree-pine", "candy-cane", "sparkle", "clover", "ribbon", "drama",
  // 2.0: the shell, tasks and the writing studio
  "circle", "circle-check-big", "calendar-range", "calendar-check", "sun-medium", "hash", "tag", "flag", "list-filter",
  "clapperboard", "list-tree", "book-text", "layout-grid", "table-2", "columns-2", "panel-right",
  "maximize-2", "minimize-2", "file-clock", "goal", "chart-column", "file-plus", "folder-plus", "folder-open",
  "corner-down-right", "arrow-right", "printer", "quote", "highlighter", "message-square", "scroll-text",
  "rows-3", "gallery-vertical", "sticky-note", "camera", "square-split-horizontal", "focus", "trending-up",
  "ellipsis-vertical", "move", "arrow-up-down", "file-output",
  // 2.3: Documents (the Word-style ribbon) and reading mode
  "bold", "italic", "underline", "strikethrough", "text-align-start", "text-align-center", "text-align-end", "text-align-justify",
  "list-indent-increase", "list-indent-decrease", "undo-2", "redo-2", "scissors", "clipboard-paste", "baseline",
  "remove-formatting", "superscript", "subscript", "a-arrow-up", "a-arrow-down", "replace", "table", "omega",
  "code", "ruler", "zoom-in", "zoom-out", "rectangle-horizontal", "rectangle-vertical", "panel-top",
  "text-cursor-input", "save", "chevron-up", "square-dashed-bottom", "book-open-text", "text-cursor",
  "letters", "text-wrap", "between-horizontal-start", "badge-check", "paintbrush", "list-ordered",
  "shuffle", "skip-forward", "timer",
];

/** Offered in the page icon picker, in picker order. */
const PAGE = [
  "file-text", "notebook-pen", "notebook-text", "book-open", "bookmark", "library", "scroll", "sticky-note",
  "lightbulb", "sparkles", "star", "heart", "flag", "target", "rocket", "compass",
  "map", "globe", "house", "briefcase", "calendar", "clock", "alarm-clock", "hourglass",
  "square-check", "list-todo", "clipboard-list", "folder", "archive", "inbox", "pen-line", "feather",
  "palette", "paintbrush", "guitar", "headphones", "camera", "film", "coffee", "utensils",
  "pizza", "apple", "plane", "car", "bike", "tent", "mountain", "trees",
  "leaf", "sprout", "flower-2", "sun", "moon", "cloud", "umbrella", "flame",
  "zap", "brain", "graduation-cap", "code-xml", "terminal", "cpu", "wallet", "piggy-bank",
  "shopping-cart", "gift", "dumbbell", "heart-pulse", "gamepad-2", "users", "message-circle", "mail",
  "phone", "lock", "key-round", "shield", "tag", "layers", "puzzle", "wrench",
  "hammer", "trophy", "crown", "gem", "telescope", "atom", "flask-conical", "chart-line",
  "newspaper", "kanban", "database", "link", "bell", "face-slightly-smiling", "hand", "party-popper",
  "cat", "dog", "baby", "anchor", "waves-horizontal", "rainbow", "sun-moon", "wand-sparkles",
];

const names = [...new Set([...UI, ...PAGE])].sort();
const missing = names.filter((n) => !existsSync(join(iconsDir, `${n}.mjs`)));
if (missing.length) {
  console.error("Unknown Lucide icons:", missing.join(", "));
  process.exit(1);
}

const nodes = {};
for (const name of names) nodes[name] = (await import(pathToFileURL(join(iconsDir, `${name}.mjs`)).href)).default;

const out = `// Generated by scripts/build-icons.mjs from Lucide (https://lucide.dev, ISC license). Do not edit.
// Each icon is a list of [tag, attributes] drawn in a 24x24 viewBox with a round 2px stroke.

export type IconNode = [tag: string, attrs: Record<string, string>][];

export const ICON_NODES = ${JSON.stringify(nodes)} as unknown as Record<IconName, IconNode>;

export const ICON_NAMES = ${JSON.stringify(names)} as const;
export type IconName = (typeof ICON_NAMES)[number];

/** Icons offered in the page icon picker, in picker order. */
export const PAGE_ICON_NAMES = ${JSON.stringify(PAGE)} as const satisfies readonly IconName[];
`;
writeFileSync(new URL("../src/icons/data.ts", import.meta.url), out);
console.log(`wrote ${names.length} icons`);

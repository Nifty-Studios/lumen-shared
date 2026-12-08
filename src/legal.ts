// Lumen's public pages (served by the sync server, see server/src/pages.ts) and the notices for
// the open-source work the apps are built on. Both apps show these under Settings › About.

/** Where the public pages live: the privacy policy, the terms, and deleting an account on the web. */
export const LUMEN_WEB = "https://lumen-sync.fly.dev";
export const PRIVACY_URL = `${LUMEN_WEB}/privacy`;
export const TERMS_URL = `${LUMEN_WEB}/terms`;
export const DELETE_ACCOUNT_URL = `${LUMEN_WEB}/account/delete`;
/** Lumen's own source, which also satisfies the MPL-2.0 notice for the editor. */
export const SOURCE_URL = "https://github.com/Nifty-Studios";

export interface Notice {
  name: string;
  license: string;
  url: string;
  /** Which app uses it (both when left out). */
  on?: "desktop" | "mobile";
}

/** The main open-source parts of Lumen, with their licenses. */
export const OPEN_SOURCE: Notice[] = [
  { name: "BlockNote (the editor)", license: "MPL-2.0", url: "https://github.com/TypeCellOS/BlockNote" },
  { name: "Tiptap and ProseMirror", license: "MIT", url: "https://tiptap.dev" },
  { name: "React", license: "MIT", url: "https://react.dev" },
  { name: "Mantine", license: "MIT", url: "https://mantine.dev" },
  { name: "Drizzle ORM", license: "Apache-2.0", url: "https://orm.drizzle.team" },
  { name: "Zod", license: "MIT", url: "https://zod.dev" },
  { name: "Lucide icons", license: "ISC", url: "https://lucide.dev" },
  { name: "Fraunces typeface", license: "OFL-1.1", url: "https://github.com/undercasetype/Fraunces" },
  { name: "Hunspell English dictionaries (wooorm/dictionaries)", license: "MIT AND BSD", url: "https://github.com/wooorm/dictionaries" },
  { name: "fflate", license: "MIT", url: "https://github.com/101arrowz/fflate" },
  { name: "Tauri", license: "MIT OR Apache-2.0", url: "https://tauri.app", on: "desktop" },
  { name: "spellbook", license: "MPL-2.0", url: "https://github.com/helix-editor/spellbook", on: "desktop" },
  { name: "PDF.js", license: "Apache-2.0", url: "https://mozilla.github.io/pdf.js/", on: "desktop" },
  { name: "pdf-lib", license: "MIT", url: "https://pdf-lib.js.org", on: "desktop" },
  { name: "pdfmake", license: "MIT", url: "http://pdfmake.org", on: "desktop" },
  { name: "docx", license: "MIT", url: "https://docx.js.org", on: "desktop" },
  { name: "mammoth.js", license: "BSD-2-Clause", url: "https://github.com/mwilliamson/mammoth.js", on: "desktop" },
  { name: "Expo", license: "MIT", url: "https://expo.dev", on: "mobile" },
  { name: "React Native", license: "MIT", url: "https://reactnative.dev", on: "mobile" },
  { name: "react-native-svg", license: "MIT", url: "https://github.com/software-mansion/react-native-svg", on: "mobile" },
  { name: "nspell", license: "MIT", url: "https://github.com/wooorm/nspell", on: "mobile" },
];

/** Open-Meteo's data is CC BY 4.0, which asks for this line wherever the weather shows up. */
export const WEATHER_CREDIT = { text: "Weather data by Open-Meteo.com (CC BY 4.0)", url: "https://open-meteo.com" };

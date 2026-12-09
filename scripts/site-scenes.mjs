// Builds the drawing code for niftystudio.co/lumen (the nifty-studio-web repo) as one browser
// module: the story themes' art (src/scenes), the sky and colors around them (computeSky,
// themeFor, moonLitPath), and the Tasks quick-add parser its demo runs. The page then draws every
// part of a theme at the size it is shown and at any hour or weather, as the app does, instead of
// loading drawings made ahead of time. Its copies of the desktop's Sky.tsx, sprites.ts and
// storybook.ts call it.
//
//   node scripts/site-scenes.mjs <nifty-studio-web>
//
// Writes <nifty-studio-web>/src/pages/lumen/vendor/lumen-scenes.js, bundled and minified with
// the site's own esbuild (from its node_modules). Run it again whenever the scenes or the sky
// change, and commit the result in the site.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const site = process.argv[2];
if (!site) throw new Error("usage: node scripts/site-scenes.mjs <nifty-studio-web>");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(resolve(site), "src", "pages", "lumen", "vendor", "lumen-scenes.js");

const { build } = await import(pathToFileURL(join(resolve(site), "node_modules", "esbuild", "lib", "main.js")).href);

const entry = `
export {
  SCENES,
  sceneOf,
  sceneLook,
  dayPart,
  SCENE_PANEL_WIDTH,
  SCENE_FLOOR_HEIGHT,
  SCENE_OVERHEAD_HEIGHT,
  SCENE_CREST,
  sceneCrest,
  sceneBackdrop,
  sceneOverhead,
  scenePanel,
  sceneHasPanel,
  sceneRail,
  sceneRailWidth,
  sceneFloor,
  sceneView,
  sceneHasView,
  sceneWeather,
  sceneHasWeather,
  sceneFlyer,
  sceneFlyerBox,
  sceneChase,
  sceneRide,
} from "./src/scenes/index.ts";
export { computeSky, themeFor, moonLitPath } from "./src/ambient/index.ts";
export { parseQuickAdd } from "./src/tasks/index.ts";
`;

const result = await build({
  stdin: { contents: entry, resolveDir: root, loader: "ts", sourcefile: "site-scenes-entry.ts" },
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  write: false,
  legalComments: "none",
});

let commit = "unknown";
try {
  commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
} catch {
  // Not a checkout: the header just says so.
}
const code = result.outputFiles[0].text;
const header = `// Lumen's theme drawings, sky and colors, built from lumen-shared ${commit} by scripts/site-scenes.mjs.\n// Generated: edit lumen-shared and run that script again instead of changing this file.\n`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, header + code);
console.log(`${out}: ${(code.length / 1024).toFixed(0)} KB`);

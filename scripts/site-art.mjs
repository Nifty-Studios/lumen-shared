// Renders the story themes' art for niftystudio.co/lumen (the nifty-studio-web repo,
// public/lumen/<theme>/): every hour's drawings as plain SVG, its sky and text colors
// (palette.json), and what its stories need (stories.json: the moment as the drawings see it,
// and the sprites a story plays over the page). The site animates them with its copy of the
// desktop's Scene.css and plays the stories with its copy of storybook.ts.
//
//   node scripts/site-art.mjs <nifty-studio-web>/public/lumen

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { registerHooks } from "node:module";

// lumen-shared's sources import each other without extensions.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (/^\.{1,2}\//.test(specifier))
        for (const ext of [".ts", "/index.ts"]) {
          try {
            return next(specifier + ext, context);
          } catch {
            // try the next
          }
        }
      throw e;
    }
  },
});

const { computeSky, themeFor } = await import("../src/ambient/index.ts");
const scenes = await import("../src/scenes/index.ts");
const { sceneLook, sceneOf, sceneRail, scenePanel, sceneBackdrop, sceneCorner, sceneFloor, sceneWeather, sceneView, sceneFlyer, sceneFlyerBox, sceneChase, sceneRide, sceneRailWidth } = scenes;

const out = process.argv[2];
if (!out) throw new Error("usage: node scripts/site-art.mjs <public/lumen>");

/**
 * The world's height in units (rail and tower are drawn this tall), and the width of its ground
 * and of the city (as wide as a big screen; the page anchors it at the right, by the stall).
 */
const H = 640;
const W = 2600;

const HOURS = {
  medieval: [
    ["morning", "dawn", "clear"],
    ["afternoon", "day", "clear"],
    ["golden", "golden", "clear"],
    ["night", "night", "clear"],
    ["midnight", "midnight", "clear"],
    ["snow", "day", "snow"],
    ["storm", "day", "storm"],
  ],
  cyberpunk: [
    ["morning", "dawn", "clear"],
    ["afternoon", "day", "clear"],
    ["golden", "golden", "clear"],
    ["night", "night", "clear"],
    ["midnight", "midnight", "clear"],
    ["rain", "night", "rain"],
  ],
};

const sizes = [];
for (const [id, hours] of Object.entries(HOURS)) {
  const dir = join(out, id);
  mkdirSync(dir, { recursive: true });
  const put = (name, text) => {
    writeFileSync(join(dir, name), text);
    sizes.push(`${id}/${name} ${(text.length / 1024).toFixed(0)}k`);
  };
  const palette = {};
  for (const [hour, envTime, envWeather] of hours) {
    const sky = computeSky({ envTime, envWeather });
    const theme = themeFor(sky, true, null, null, sceneOf(id));
    const look = sceneLook(sky, theme, true);
    put(`${hour}-rail.svg`, sceneRail(id, look, H).svg);
    put(`${hour}-floor.svg`, sceneFloor(id, look, W).svg);
    put(`${hour}-corner.svg`, sceneCorner(id, look).svg);
    if (id === "medieval") {
      put(`${hour}-panel.svg`, scenePanel(id, look, H).svg);
      put(`${hour}-backdrop.svg`, sceneBackdrop(id, look).svg);
    } else {
      // The city, as wide as the ground, with the rail at its right (12 in, as in the app: the
      // page puts the view 12 past its edge). Its quiet stretch is where the page's headline
      // stands on laptop and desktop screens (the art is scaled to the hero's height), so the
      // mural's great face comes out just right of the words, by the stall.
      put(`${hour}-view.svg`, sceneView(id, look, W + 12, H, sceneRailWidth(id), [W - 940, W - 350]).svg);
    }
    const weather = sceneWeather(id, look, 1600, H + 120);
    if (weather) put(`${hour}-weather.svg`, weather.svg);
    put(
      `${hour}-stories.json`,
      JSON.stringify({
        look,
        flyer: sceneFlyer(id, look),
        flyerBox: id === "medieval" ? sceneFlyerBox(id) : null,
        chase: sceneChase(id, look),
        ride: sceneRide(id, look),
      }),
    );
    palette[hour] = {
      skyTop: theme.skyTop,
      skyMid: theme.skyMid,
      skyBottom: theme.skyBottom,
      solid: theme.solid,
      text: theme.text,
      muted: theme.muted,
      accent: theme.accent,
      accentText: theme.accentText,
      label: sky.label,
    };
  }
  put("palette.json", JSON.stringify(palette, null, 2));
}
console.log(sizes.join("\n"));

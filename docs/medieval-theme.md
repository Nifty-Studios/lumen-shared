# The Medieval theme: how it is made and how it gets on screen

This is the working manual for the Medieval theme (`scene: "medieval"`). It covers the story, the
pixel-art method, how things move, and how each drawing is placed behind or over Lumen's own
interface. Read it before changing the theme or building another pixel theme the same way.

Code: `shared/src/scenes/medieval.ts` (all the art), `shared/src/scenes/pixel.ts` (the pixel
engine), `shared/src/scenes/kit.ts` (shared drawing kit, `dayPart`), `shared/src/scenes/index.ts`
(the registry the apps call). Desktop: `desktop/src/ambient/Scene.tsx` (where each drawing goes),
`Scene.css` (all animations), `sprites.ts` (moves animated parts onto GPU layers), `storybook.ts`
(what the characters do when clicked). Tests: `shared/src/scenes/scenes.test.ts`.

## 1. The story

The theme is a ballad that plays out over the day. The part of the day comes from the sun, the
same sun the sky draws (`dayPart` in `kit.ts`): above -4 degrees it is day, rising or setting tells
morning from afternoon, and a setting sun below 12 degrees is golden hour. After dark, a setting sun
means night (evening until solar midnight) and a rising one means "midnight" (the small hours until
dawn). The sky moods in Settings map onto it: First light = morning, Day = afternoon,
Golden = golden, Night = night, Midnight = midnight.

| Part | Sidebar (the tower) | Page edge (the oak) | Ground along the page |
|---|---|---|---|
| Morning | The princess at her window, a bird on the flower box | The knight playing his harp under a green oak, notes rising; a baby dragon by him; butterflies, birds | His pavilion, a signpost, his horse grazing, rabbits |
| Afternoon | She watches, a tear on her cheek | He is wounded and bleeding and still plays; the dragon is bigger; his shield is dented | The same, the rabbits fewer |
| Golden hour | Her tear runs down her cheek; lamps lit; fireflies | The oak has turned gold; his cape is full of holes and half his helm is broken away, showing his face; the dragon is full grown (as long as the skeleton later) and lies behind him; arrows in the ground and his split shield; the lantern lit; an owl's eyes in the hollow | Fireflies over the grass |
| Night | Nobody: a long knotted cloth hangs from her window to the ground; the shrubs at the foot are burning; bats | Nobody under the oak, its gold dimmed; fires in the grass | The pavilion abandoned; fires along the plain |
| Midnight | All grey; the tower is mouldy and cracked, cobwebs, a crow on the sill, a spider | The oak withered; the knight lies stabbed beside it in his blood, his harp on the ground; a crow on a bare limb | The dragon's skeleton at the far end, crows picking at it; the pavilion fallen |

The weather happens in every part: rain or snow falls over the whole window (section 6), puddles
or settled snow show on the ground, and the theme's own colours keep the hour.

**The snow day** (`snowDay(c)` in medieval.ts: snowing, and morning, afternoon or golden hour) is
an extra scene on top of the hour, never a replacement for it. The princess comes down from her
tower (her window is empty and her footprints lead from the door) and builds a snowman under the
oak, patting and packing it while it goes up a ball at a time (`px-f4`: base, body, head, then
dressed in the knight's blue scarf with a carrot nose and holly). The knight puts his harp down
and stands guard, sword planted, turning to look one way and then the other (`lookAround`, the
sprite and its mirror image taking turns). **Everything else stays as the hour has it**: his
wounds, his broken helm and torn cape, the blood on the grass, the dented or split shield, the
arrows, the size of the dragon (which keeps by his back while the snowman takes its spot), and
her tears from the afternoon on. The corner (Settings and the phone) has a small pair of them at
the tower's foot. Still art shows the finished snowman. `scenes.test.ts` checks that the snow day
changes none of the story.

**The storm dance** (`stormDance(c)`: a heavy storm, not plain rain, in the morning, afternoon or
golden hour; snow wins if both) follows the same rule. She comes down from her tower (window
empty, muddy footprints from the door) and the two of them dance in the mud under the oak, facing
each other: hands held, a twirl under his raised hand, a hop that kicks up mud (`px-splash`), a
twirl. The four beats are `dance(c, beats)`: each beat a picture *and* a position, all on one
2.4 s round (`BEAT_ROUND`), so the three dancers stay in time. The knight's poses are
`knightStanding(state, "hands" | "lift")` (no harp, mud up his legs) mirrored to face right; hers
are `princessDance("hands" | "twirl", part)` mirrored to face left (no cloak in the rain, mud on
the hem, her tears as the hour has them). The dragon dances at its size for the hour
(`dragonDance`): baby and young hop and turn about, the grown one lies behind them and nods. It
is still `p.actor("dragon")`, so a tap flies it with fire from the afternoon on and it lands back
in the dance. The ground between x 12 and 110 is churned to mud (`mudGround`: ruts full of rain,
footprints). His wounds, helm, cape, the blood on the grass, the dragon's size and her tears stay
as the hour has them, and `scenes.test.ts` checks it. A tap on either of them sends her twirling
away from him along the mud and back into his arms (`twirl` in storybook.ts): the pair hold the
beat where he lifts his hand (inline `opacity !important` on their frame layers, so the dance runs
on underneath), her layer steps 24 art pixels out and back, turning at every step, and they rejoin
the dance in time; three hearts when she's home. The corner has her small, spinning, with a little dragon (`stormDanceSmall`,
`DRAGON_SMALL`).

## 2. The pieces and where they sit

The registry (`shared/src/scenes/index.ts`) gives every theme the same slots, and two optional
ones that the Medieval theme uses:

| Function | Size (units) | What it is in this theme |
|---|---|---|
| `sceneBackdrop` | 1200 x 800 | Hills, a castle and woods, far behind the glass |
| `sceneOverhead` | window width x 96 | Pennants across the top of the window |
| `sceneCrest` | 272 x 60 | The stone lintel at the top of the sidebar, banners and torches |
| `scenePanel` (optional) | 272 x sidebar height | **The whole sidebar is the tower** |
| `sceneCorner` | 272 x 140 | A small tower on the plain: the Settings picker and the phone |
| `sceneRail` | `sceneRailWidth` (320) x page height | The great oak and the knight, up the right side of the page |
| `sceneFloor` | page width x 64 | The ground along the bottom of the page |
| `scenePerch` | 120 x 44 | Who sits on top of a dialog (the dragon asleep, a candle, a crow) |
| `sceneWeather` (optional) | window size | **Rain and snow over the whole window** |
| `sceneFlyer` | 120 x 64 | The dragon in flight, for the story in `storybook.ts` |

`sceneHasPanel(id)`, `sceneHasWeather(id)` and `sceneRailWidth(id)` tell the apps whether a theme
fills the sidebar, draws its own weather, and how wide its rail is. Themes that don't set them keep
the old behaviour (corner vignette, the sky's rain, a 240-wide rail).

On the desktop, back to front:

```
 .sky (fixed, behind everything)
   gradient, sun/moon, clouds
   SceneBackdrop ............ medievalBackdrop
   sky rain/snow ............ left out: the theme draws its own (Sky.tsx, sceneHasWeather)
 glass panels
   section rail (icons)
   sidebar  aside.glass ..... backdrop-filter makes it a stacking context and a containing block
     ScenePanel ............. medievalPanel, absolute inset 0, z-index -1:
                              over the glass fill, under every word in the sidebar
     SceneCrest ............. medievalCrest, in the flow at the top
     clock, lists, cards .... Lumen's own UI, on top of the tower
     .scene-panel-foot ...... 96 px spacer so the list stops above the door and the grass
   page sheet
     ScenePage: floor ....... medievalFloor along the bottom
     ScenePage: rail ........ medievalRail up the right; the text column moves left (--scene-rail)
     .kd-flight ............. the flying dragon: z -1 (behind the words) over the page,
                              z 6 while it takes off and lands
 SceneWeather ............... medievalWeather, fixed, z 14: over the glass and the words
 SceneOverhead .............. medievalOverhead, fixed, z 15
 dialogs (+ ScenePerch) ..... medievalPerch stands on the dialog's top edge
 bursts ..................... hearts, notes, smoke, fixed, z 40
```

How the sidebar tower lines up with the sidebar's contents (CSS px from the sidebar's top-left,
which are also drawing units, since the sidebar is 272 px wide and the panel is 272 units):

- The clock's words end about x 180. The window is at x 202-230, y 76-108 (art pixels
  `{x: 101, y: 38, w: 14, h: 16}` at 2 units each), so the princess sits beside the clock.
- The middle of the tower, behind the page list, is plain dark stone. Never put small upright marks
  there (arrow slits, threads, signs): beside the list they read as a text caret or a scrollbar.
  Life goes at the edges (ivy, the cloth, torches) and at the foot (door, plinth, grass, fires).
- The panel is drawn with `preserveAspectRatio="xMidYMax slice"` and its height is the sidebar's
  height rounded up to 4 px, so it is never scaled: the foot of the tower always meets the bottom,
  and the top (her window) moves by at most 3 px.

Clicking: `.scene` has `pointer-events: none` and only `[data-poke]` parts take clicks. In the
sidebar the words cover most of the tower, so `ScenePanel` listens for clicks on the whole sidebar:
when a click did not land on one of the sidebar's own controls (buttons, links, rows, anything in
`OWN` in Scene.tsx), it asks `document.elementsFromPoint` what is drawn under the pointer and pokes
that. This is how the princess gets clicked through the clock.

## 3. Pixel art in SVG: the engine (`pixel.ts`)

Everything is painted on a `Pix`, a grid of square pixels holding colour strings (or null), then
written out as SVG. The art is drawn at **U = 2 drawing units per art pixel** (the backdrop uses 4),
and a drawing unit is a CSS pixel when the drawing isn't scaled.

- Shapes: `rect`, `ellipse`, `poly` (any polygon), `taper` (a stroke along points that narrows
  from `w0` to `w1`: necks, tails, limbs, branches), `line`, `shape` (any inside-test).
- Fills are a colour or a function `(x, y) => colour | null`, so a shape can be shaded per pixel.
- Shading: `ramp(colours, t, x, y)` picks from a dark-to-light ramp with ordered (Bayer 4x4)
  dithering between steps. `lit(...)`/`shade(...)` light a part from the upper left (the moon),
  so every part is lit the same way.
- `outline(colour)` draws the dark rim pixel artists put round a sprite; `stamp(other, dx, dy, flip)`
  composites one Pix onto another; `map(fn)` recolours every pixel (used for grading);
  `snow(colour)` settles snow on every top edge.
- Little sprites are drawn as text grids (`grid(lines, key)`): the princess, birds,
  rabbits, butterflies, bats, the flames.
- Helpers both pixel themes use live at the end of pixel.ts: `hash`, `clampI`, `cols`, `rows`,
  `grid`, `turnAt`. The Cyberpunk city (`shared/docs/cyberpunk-theme.md`) is built on this engine.
- `svg(x, y, u)` writes the grid as one `<path>` per colour, horizontal runs merged and stacked
  rows merged, with `shape-rendering="crispEdges"`. That keeps a 160 x 450 drawing to a few hundred
  path commands, and the browser and `react-native-svg` draw the same pixels.

The palettes at the top of medieval.ts are ramps that run dark to light (`STONE`, `LEAF`,
`GOLDLEAF`, `STEEL`, `SCALE`, `BONE`, `FIRE`...). Shadows lean blue and lights lean warm, as in
painted pixel art. Big shapes are shaded with the ramp, then given texture with a fixed per-pixel
hash (`hash(x, y)`), never `Math.random`, so a redraw doesn't make the texture crawl.

Node runs this TypeScript by stripping types, so the files must stay "erasable": no constructor
parameter properties, enums or namespaces.

## 4. Light for the hour

Each drawing is painted once in neutral daylight colours and then lit for the hour:

- `grader(part)` returns a colour function per part of the day: rose light and misty blue shade in
  the morning, clear and a little warm in the afternoon, gilded with long violet shade at golden
  hour, drained moonlight at night, and plain grey at midnight. It is memoised per colour.
- `out(c, px, ox, oy)` grades a layer (and adds firelight) and writes it; `glow(c, px, ...)` writes a
  layer with its own colours. Fire, candlelight, lit windows and blood use `glow`, so they keep their
  colour in the dark and in the grey.
- Fires register in `c.fires`; `firelight` then warms every pixel near them in stepped, dithered
  bands, the way pixel artists paint light. `lightPool` adds a soft glow on top that flickers.
- The night oak keeps its gold, dimmed: its leaves are drawn with `GOLDLEAF` and graded with
  `dimGold()` instead of the night grade.
- `awake(part)` is true for morning, afternoon and golden: when the characters are out.

## 5. How things move

Pixel art must never be drawn between pixels, so nothing slides or eases. There are three kinds of
motion, and every one is a CSS animation on a class the art asks for with `p.move(cls, ...)`. That
emits `class="lm-<cls>"` plus the timing and any CSS variables as inline style, and only when the
look is animated (with motion set to "still" the art has no classes at all). The keyframes are in
`desktop/src/ambient/Scene.css` under "Medieval: pixel art". Medieval classes start with `px-`
(another theme already has `lm-cross`).

| Helper (medieval.ts) | Class | What it does |
|---|---|---|
| `frames(c, pics, ...)` | `px-f2` / `px-f3` / `px-f4` | Two to four pictures of one thing take turns, in the order listed (flames, flags, the strumming hand, a swinging lantern, the grazing horse, the snowman going up). `move` writes delays negative, so picture i gets `turnAt(i, n, period)`; counting up instead plays them backwards |
| `lookAround(c, body, blood, ...)` | `px-f2` | A figure and its mirror image take turns: the knight on guard looking left, then right |
| `dance(c, beats)` | `px-f2` / `px-f4` | Like `frames`, but every beat also has its own position: dancers step and hop in time with each other |
| `splashes(c, feet)` | `px-splash` | Mud kicked up on the hop, once a round |
| `drift(c, body, dx, dy, ...)` | `px-rise`, `px-ember`, `px-smoke`, `px-song`, `px-zzz`, `px-leaf` | Moves off and fades in `steps(--n)`, one pixel a step (notes, embers, smoke, leaves) |
| `nudge(c, body, ...)` | `px-nudge` | A whole layer shifts one pixel and back in the wind (leaf clumps, ivy, the spider) |
| `wander(c, body, path, ...)` | `px-wander`, `px-firefly` | Flits to three points and home, a pixel a step (butterflies, bats; fireflies also blink) |
| `eyes(...)` | `px-wink` | The owl blinks now and then |
| `lightPool(...)` | `px-flicker` | Firelight flickers |
| `birds(...)` | `px-fly` | Birds cross and the sky is empty for a while |
| `weatherSheets(...)` | `px-pour` | Rain and snow (section 6) |

With motion set to "calm", frame swaps and flickers hold their first frame and the things that
travel stay home (the `[data-motion="calm"]` rules at the end of the block). Every new class needs
its keyframes and a calm rule.

Characters are marked with `p.actor(name, [x, y])` (`data-actor`, `data-poke`, a pivot). They move
only by swapping pictures, never by bending.

### Getting the motion onto the GPU (`desktop/src/ambient/sprites.ts`)

WebView2 cannot hand animations of SVG parts to the compositor. Every frame would restyle and
repaint the window on the main thread, and typing would wait behind the flames. So after each
drawing is inserted, `liftMovingParts(host)` does this:

1. Measures every `lm-*` part and every `[data-actor]` (while `lm-measuring` freezes them).
2. Builds a "stage" the size of the viewBox over the SVG, scaled with the SVG's screen matrix.
3. Copies each moving part into its own small HTML layer at the same place and pivot, moving its
   class, timing and variables there. Still pieces that are painted over a moving one are lifted
   too, in document order, so the drawing's paint order holds.
4. Hides the originals in the SVG (`display:none`) and strips their animation classes.

Transform and opacity animations on HTML layers run on the compositor, so after layout the
drawing costs the main thread nothing. The cleanup takes the stage away and **puts the drawing
back** (styles, classes, `data-lm-part`). React StrictMode runs effects twice in development, and
without that restore the second lift copied the hidden characters again. The knight and dragon
were doubled, and the dragon seemed to stay in its spot while its copy flew.

While the person types, `quiet.ts` pauses every animation inside `.sky, .scene` (on light-motion
machines), so the theme never competes with the editor.

### The stories (`desktop/src/ambient/storybook.ts`)

A click on a character plays its story: the knight and the princess send hearts to each other
(his harp gives notes too), and the baby dragon puffs smoke. From the afternoon the dragon flies a
loop over the page, behind the writing, and lands back: `dragonFlight` draws `sceneFlyer` at the
dragon's scale (twice as big at golden hour; whole-number scales keep pixels square). It hides
**every** `[data-actor="dragon"]` in that drawing while it is up. The dragon asleep on a dialog
breathes out a "z". Everything is Web Animations on transforms and opacity, in steps, and removes
itself when done.

## 6. Weather over the whole window

`medievalWeather(p, w, h)` draws rain or snow as two sheets (far: fainter and slower; near). Each
sheet is one rectangle filled with an SVG `<pattern>` tile of pixel drops, and it animates with
`px-pour`, a translate of exactly one tile in `--n` steps. Because the tile repeats, the sheet looks
the same after one tile, so the loop never shows. The maths:

- Each step moves the sheet `sx` across and `sy` down (art pixels): rain far 2 x 6, rain near
  3 x 9, snow 1 x 2. The tile is `n` steps in each direction (`tw = sx * n`, `th = sy * n`), so
  every step is a whole number of pixels and the slant is the same as the drops' own lean.
- `dx` is positive: rain and snow drift **to the right** with the wind, and the streaks lean the
  same way (one pixel across for every three down, the bright end leading).
- Drops sit on a jittered grid inside the tile (a few columns x rows, random within each cell), so
  there are no clumps and no visible rows. Small tiles with two or three drops showed rows across
  the window; the tiles are now 240 x 720 px for rain and 240 x 480 px for snow.
- Speeds: rain 360 (far) and 720 (near) px a second, snow 40 and 64; a storm a third faster.
  Opacity 0.45 (far) and 0.8 (near), so the words stay readable through it.
- The desktop draws it at the window's size rounded up to 120 px (`SceneWeather`), at one unit per
  pixel, so the drops are never resampled. It redraws only when the rain itself changes (part of
  the day, rain/snow/storm, motion, size), so the fall doesn't restart when the light shifts.

`sceneHasWeather` makes `Sky.tsx` leave out the sky's own rain, so there is only one fall. The rail,
floor and panel no longer draw falling weather. They show it on the ground instead: puddles in the
grass in rain (`meadow`), snow along every top edge in snow. The corner (Settings picker, phone)
still has a single near sheet of its own.

## 7. Sizes and scaling

- The rail is drawn 320 units wide for a page tall enough. When the room right of the text column
  is narrower, `ScenePage` scales it down (`xMaxYMax meet`) like every theme's rail; on a
  1536 x 864 window (1920 x 1080 at 125%) it has its full width. The oak's trunk is at art x 130, the
  knight at x 30 (feet on the ground line `gy`), the grown dragon from x 2 behind him.
- The floor keeps its pavilion and horse out of the rightmost 170 art pixels, which belong to the
  rail.
- Mobile uses the same corner and floor (`SceneLayer`, `SceneGround`). They are narrower, so the
  floor leaves out the pavilion and horse when there is no room.

## 8. Seeing it while you work

Two loops, both quick:

**Headless renders, for the art.** The drawings are plain functions that return SVG text, so they
can be rendered without the app. Write a small TypeScript script that imports the scene functions
from `shared/src/scenes/index.ts` and builds a look:
`sceneLook(computeSky({ envTime, envWeather }), themeFor(sky, dark, null, null, sceneOf("medieval")), animated)`.
Put the SVG strings in an HTML page that mocks the window (sidebar 272 px wide, page sheet, rail,
floor, a `position:fixed` weather layer), then screenshot it with headless Edge or Chrome:
`msedge --headless=new --screenshot=out.png --window-size=1440,900 file:///.../page.html`.
For a close look, render one piece with a cropped `viewBox` and a larger width. Node runs the
TypeScript directly, but the shared sources use extensionless imports, so register a resolve hook
that retries a failed relative import with `.ts` and `/index.ts`:

```js
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (e) {
      if (/^\.{1,2}\//.test(specifier)) for (const ext of [".ts", "/index.ts"]) { try { return next(specifier + ext, context); } catch {} }
      throw e;
    }
  },
});
```

Run with `node --import file:///path/to/hooks.mjs gallery.ts`. Timing the drawings the same way is
worth doing after big changes: today the rail takes 15-30 ms, everything else under 10 ms, and a
full redraw only happens when the light or the weather really changes.

**The real app, for placement and motion.** Run the desktop on a scratch database with the
DevTools port open (see "Testing the desktop without touching real notes" in `C:\Lumen\CLAUDE.md`):

```
LUMEN_DATA_DIR=<scratch> WEBVIEW2_USER_DATA_FOLDER=<scratch>/wv2 \
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 VITE_LUMEN_SERVER= pnpm tauri dev
```

Then drive it over the DevTools protocol: `Page.captureScreenshot` for pictures and
`Runtime.evaluate` for everything else. To change the hour, import the app's own client module
(its URL from `performance.getEntriesByType("resource")`, `/src/db/client.ts?t=...`) and call
`lumen.updateSettings({ envTime: "dawn" | "day" | "golden" | "night" | "midnight", envWeather: "clear" | "rain" | "snow" | "storm" })`.
Open a page with `window.__nav.go({ section: "notes", pageId })` (dev builds only). Click with
`element.click()` or a dispatched `MouseEvent`, never by screen coordinates: a mistaken coordinate
can hit the window's close button. Useful checks: one `.lm-stage` per drawing, one
`div[data-actor="dragon"]`, and every `[data-actor="dragon"]` at opacity 0 during a flight.

## 9. Changing or adding to it

1. Draw it on a `Pix` with the ramps, lit from the upper left, outlined if it is a figure.
2. Write it with `out()` so it takes the hour's light, or `glow()` if it makes its own light.
3. Decide when it shows (`part`, `awake(part)`, the weather, the season, `look.celebration`).
4. If it moves, use `frames`, `drift`, `nudge` or `wander`, in whole pixels. For a new class, add
   keyframes and a calm rule in Scene.css, starting the class with `px-`.
5. If it can be clicked, give it `p.poke(name)`; if it is a character, `p.actor(name, pivot)`. Give
   it a story in `storybook.ts` if it should do more than hop.
6. Keep it out of the words: the middle of the tower, the text column of the page, and the top
   left of the sidebar (the clock) stay plain.
7. Run `pnpm test` in shared (`scenes.test.ts` draws every theme in 33 looks and checks the
   SVG, the story by the hour, and the rain's direction), `pnpm typecheck` in shared, desktop and
   mobile, then look at it in the app at every hour and in rain and snow.

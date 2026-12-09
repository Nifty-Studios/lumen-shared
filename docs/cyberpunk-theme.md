# The Cyberpunk theme

A city of glass and neon in pixel art, built on the Medieval theme's engine. Read
`medieval-theme.md` first: the pixel engine (`pixel.ts`), how drawings are lit per part of the day,
the `px-*` animations, layering, and how to preview and test all apply here too. This file covers
what the city adds.

Code: `shared/src/scenes/cyberpunk.ts` (all the pixel art, the courier's car and ride),
`shared/src/scenes/cyberpunk-city.ts` (the view through the page, in vector),
`shared/src/scenes/graffiti.ts` (the spray paint, in vector), the desktop's `storybook.ts`
(taps), `Scene.tsx` (`ScenePage` draws the view), `Scene.css` (`px-beacon`, `px-buzz`,
`px-drip`, `px-walk`, `.scene-view`, `.kd-flight`) and `SceneSkin.css` (the interface).

## 1. The pieces

| Slot | What it is |
|---|---|
| `panel` (sidebar) | A **brick building with graffiti**. On the roof, against the sky: a water tower on its legs (tagged), a vent, an aerial. Under the parapet beside the clock, a **neon sign** on a dark board: a pink ring with a cyan bolt in it, the city's light switch. Old brick down the wall, each brick its own shade; behind the page list the bricks sink a step, scattered, and the mortar darkens, so the words stay easy to read. Half way down, a grey patch where the city painted over an old tag (it still shows through). At the foot: a shop's roller shutter with a **throw-up** across it (fat made-up bubble letters, pink to violet, a cyan 3D edge, paint running) signed with a crowned tag, a side door with a robot-cat stencil and a tag, a caged lamp over the door with a tag beside it, rubbish bags, the sidewalk |
| `view` (the page) | **The page is a window on the city**, the only theme that draws one, and the only piece drawn smooth, not in pixels (user, 2026-12-08: "a beautiful cyberpunk city", after a pixel city read as too plain; then "make it similar to the pic", "some should be smaller buildings seen afar", "only the tower has a good design"). Back to front: landmarks standing out of the haze (a needle with a pod, a flared crown, twin spires), a low city spread along the far shore, the middle city's towers, each one of seven designs (section 7), great LED screens with faces in LED pixels (a woman with a blue bob on the mural tower beside the words, a robot, a fox mask) and vertical signs, sky traffic, low streets in front, the waterfront row, the water holding the lights. **The tower with the ring of light** (`ringTower`) stands over the noodle stall. By day the city wears the hour's colours (pastel stone and glass in the morning and afternoon, warm brick at golden hour) and the sun lights one side of each tower; after dark it is lit floor by floor. The sky is left out. See section 7 |
| `rail` (right of the page) | A brick building up the right edge (windows, air conditioners, a vertical neon sign, a screen whose pictures take turns), wires across, the **noodle stall** at its foot with its cast, and the courier's **flying car** at the kerb from morning until night (a long low nose, a canopy of dark glass, a swept fin over the thruster, a door that swings up; two fans glow in its wells where wheels would be, and a neon line runs along its flank) |
| `floor` | The street along the bottom of the page: lamps, a steaming manhole, a bin, a hydrant, passers-by walking both ways (umbrellas with lit rims in the rain). It keeps the right 170 art pixels for the stall |
| `backdrop` | Three planes of towers in the sky's colours (rows of window glass by day, lit windows after dark), sky bridges, screens with halos, beacons, rooftop tanks and aerials, three traffic lanes |
| `crest` | Two sky lanes of traffic over the tower's crown |
| `overhead` | Two cables sagging across the window with paper lanterns. Nothing hangs lower: signs here covered the page's top bar |
| `perch` | The robot cat (asleep, with a "z", in the small hours) |
| `corner` | A little city: the tower with its ring, the stall, the cat. It is the picture in Settings and the phone's sky card |
| `weather` | Rain straight down in whole pixels (after dark some drops carry a sign's colour); snow drifting |

## 2. The day

| Part | Wall and view | Stall and cast |
|---|---|---|
| Morning | A rose haze over the city; the neon is pale glass | Shutter half up; the courier stands at the counter with a cup, her car parked at the kerb; the drone delivers a parcel; the cat sits on the awning |
| Afternoon | Hazy grey-blue daylight over the towers; signs are pale glass | The lunch rush: she eats at the counter, her order box by her stool |
| Golden | An orange city; the neon, the lamp over the door and the tower's ring come on | She sits at the wheel of her car, its door up; windows light up |
| Night | A violet glow over the city, lit floor by floor; the crown's floors lit | Lanterns lit; she eats at the counter in the lamplight, her box by her stool; the cat on an air conditioner, eyes glowing; the drone flies light |
| Small hours | Fewer windows, the far towers gone grey, the bolt stuttering (`px-buzz`) | The shutter down, one lantern, no cook, no courier and no car, the cat asleep on the stall's roof, the drone docked there |

## 3. Light

- `grader(part)` grades everything that isn't a light source. The night is blue violet and the
  small hours colder still.
- `out(c, px)` writes a layer graded for the hour and coloured by the signs (`spill`).
  `glow(c, px)` writes its own light (neon, screens, lit windows). `lamplit(c, px)` is for things
  under the stall's lanterns after dark: they keep their colour, warmed, instead of sinking into
  the night (the stall's inside, the cook, the courier at the counter).
- **Spill:** from golden hour on, `addLight(c, x, y, r, colour, k)` (call it *before* drawing)
  makes everything drawn with `out` within `r` take the light's colour in three stepped bands,
  screened on and dithered where the bands meet.
- **Neon:** `neon(c, shape, palette, x, y, {buzz})` draws a tube (white core) with a dithered
  halo. By day it is pale glass. It is marked `p.light`, so the light switch puts it out.
  `lettering([...])` makes signs from ten made-up 5 x 5 letters, so no sign says anything and none
  is anyone's brand. `BOWL` is the noodle sign.
- **The neon on the wall is the city's light switch** (`p.poke("light")`): a tap puts out every
  sign, lantern, bulb and street lamp marked `p.light`. CSS keeps it from hopping. The tower's ring
  in the view is not a switch (`ring(..., switchable = false)`): the view lies behind the words,
  where a click belongs to the editor.
- **Graffiti** is vector, not pixels (`graffiti.ts`): it is sprayed by hand over the pixel bricks,
  so it keeps soft round edges and a faint overspray. `throwUp(letters, ...)` (bubble letters
  from six made-up skeletons), `tag(which, ...)` (three made-up scribbles, with a crown or an
  underline), `stencilCat(...)`. The colours come in graded for the hour (`sprayed(c, lamp)`, which
  leans toward the lamp-lit colours after dark), so the paint sinks into the night with the wall.

## 4. Motion

| Helper | Class | Use |
|---|---|---|
| `frames(c, pics, x, y, period, delay, light)` | `px-f2`/`f3`/`f4` | The cook ladling, the courier eating, the cat's tail, the drone's rotors, the screen's pictures, the light running round the ring. `light` = true (graded), false (its own light) or `"lamp"` |
| `drift(c, body, dx, dy, duration, delay, cls)` | `px-smoke`, `px-drip`, `px-zzz` | Steam off the pot and the manholes, drips off the awning, the cat's "z" |
| `beacon(c, body, period, delay)` | `px-beacon` | Red lights that flash now and then (antenna, shoulders, the drone) |
| `lane(c, W, y, gap, dir, period, body, seed)` | `px-pour` | Traffic: cars spaced `gap` apart on a strip one gap wider than the drawing at each end, moved one gap a loop, so it never jumps. Dark shapes by day, white lights coming and red going after dark |
| walkers in `cyberpunkFloor` | `px-walk` (+ `px-f2` steps) | Across the room left of the stall, fading in and out at the ends. Calm hides them; still art stands them along the sidewalk |
| `p.move("px-nudge")` | `px-nudge` | The drone bobbing a pixel |

## 5. Stories (desktop `storybook.ts`)

- **Courier at the counter** (afternoon and night, when her order box, the `bag` actor, sits by
  her stool; tapping the box does the same): `snatch(...)`. A thief slips out of the building's
  door beside the stall (marked in the rail with an unseen `<rect data-mark="door">`), creeps to
  the box, grabs it (a "!" pops over her) and bolts down the street; she jumps down and runs him
  down; they brawl in a cloud of dust that shakes; he's left seeing stars while she holds the box
  up high, then carries it back to her stool; he gets up and limps off, fading out. About nine
  seconds. Calm motion (`reduce()`): no chase, he's there by the box, a cloud, and it's back.
  - The pictures come from `sceneChase("cyberpunk")` (`CYBERPUNK_CHASE`: `sneak`, `flee`, `run`,
    `chase`, `brawl`, `down`, `cheer`, `carry`), all facing left and mirrored with `scale(-1, 1)`
    round the foot (`SceneSprite.foot`, the bottom middle). They are drawn at the street's scale
    and walk a pixel of the art at a time: each piece gets beats (`{at, x, face, show, fade}`)
    that become `steps(n)` keyframes. The runners' pictures turn at the pace they move, so feet
    don't slide.
  - Everything is put on the animations' own clock at the tap: the box and her seated picture are
    hidden by opacity animations, the "!" and the bursts start with a `delay`. Not timers: a
    window's timers can be held back while its animations run on, and once the box sat there
    while he ran off with it.
- **Her ride** (tapping her in the morning, or her car at any hour it's there): `drive(...)`. She
  walks from the counter to the car, the gull-wing door swings up, she climbs in and it comes
  down; the fans roar and it lifts in a puff of smoke, flies out over the page, away into the city
  behind the words (smaller, in the `.kd-flight` layer under the text), comes round and back over
  the stall, and settles at the kerb; the door goes up, she climbs out, walks back and turns to
  face the way she was, and it comes down behind her. About fourteen seconds from the counter. At
  golden hour she's at the wheel already: the door comes down for the ride and goes up after.
  Calm motion: the door just goes up and comes down.
  - The pictures come from `sceneRide("cyberpunk")` (`CYBERPUNK_RIDE`: `parked`, `opening`,
    `open`, `step`, `seated`, `closing`, `ready`, `fly`, `walk`, `stand`), all facing left. The
    car's pictures share one canvas (`SCENE_CAR`, 160 x 104 units), the size of the unseen
    `<rect data-mark="car">` in the rail, so each pose stands exactly where the parked car was;
    `sprites.ts` leaves marks in place (`data-mark` is never lifted, or it measured 0 x 0).
  - Timed from where it lands (`out`): the poses for getting out run backwards from it, so the
    car never vanishes between landing and the door going up.
- **Redraws mid-story:** the rail is redrawn when the sky moves on (every minute, live) or the
  window is resized, and the fresh copies of the actors a story has taken out of the picture
  would be back in it. `offstage(drawing, names, hide, show)` hides every copy of the named
  actors, now and as more turn up (a `MutationObserver`), until the story ends; `away(...)` uses
  it for the opacity animations of the snatch and the ride, and the dragon's flight uses it too.
  Never hold on to the elements found at the tap.
- **Cook:** steam. **Cat:** hearts (a "z" in the small hours). **Drone:** `rise` climbs a pixel at
  a time, hangs, and settles.

## 6. Rules learned while drawing it

- Keep the wall plain behind the page list: the bricks sink and the mortar darkens there (`plain`).
  The paint stays out of the list too, apart from the faint buffed-over patch.
- **The street's paint stays in the bottom 48 art pixels of the sidebar**, the room the sidebar
  leaves at its foot (`.scene-panel-foot`, 96 px). The last row, Trash, sits right above it: tags
  over the shutter sprayed straight across "Trash".
- The neon sits beside the clock, never behind its digits.
- In the view, keep busy things away from the text column (`words`, the column's left and right
  edges in the view): screens, the mural, decks and the traffic only beside it; behind the words
  stand the far landmarks and lower towers (`quiet` plots). Bridges drawn across the column cut
  through the heading, and traffic streaks under a line of text read as crossing it out.
- Not everything is a skyscraper (user: "some should be smaller buildings seen afar"): the city
  climbs from low streets and a low far shore to a few very tall towers, with sky between them.
  Beside the words most towers are mid-rise and only now and then one is very tall.
- Give every building a design (user: "only the tower has a good design"): plain boxes in one
  colour read as filler next to the ringed tower. Each tower gets a crown (setbacks, a mast, a
  helipad, a spire, a slanted top, roof clutter), its own material and a lit or shaded side face.
- Draw each building on its own stream of chance (`own`): lights after dark take more chances
  than daylight, and with one stream the whole skyline shuffled between golden hour and night.
  `scenes.test.ts` checks every building stands where it stood at noon.
- A thin tall mast in a margin read as a glitch line down the page; it's gone.
- Tint the haze by the hour: a flat dark city by day looked like night. By day keep beacons and
  traffic faint (red dots everywhere looked like noise, streaks like scratches).
- The reference the user gave was a still from a video game; take its mood only (density, dark
  giants with thin neon, a huge mural screen, reflections). No landmark shapes, characters, ads
  or brand names from it: the mast once had chevron rings like the game's own tower.
- Picture loops: a picture's share of its round must be whole hundredths of a second (`move()`
  writes times to the hundredth). A runner's four pictures in 0.24 s were written in tenths once:
  two showed at once, then none. `scenes.test.ts` checks every loop.
- Nothing from the overhead may reach the page's top bar.
- The rain's tile is 120 pixels wide like the Medieval sheets. A 40-wide tile made it three times
  as dense.
- Special days (`festive`, `bulbs`): a string of bulbs along the awning in the day's colours, and a
  tree, pumpkin, heart, eggs, balloons or a pennant on the counter (and on the sidewalk, and in the
  little city).

## 7. The view through the page (desktop)

- `ScenePage` draws `sceneView(scene, look, width + 20, height + 20, railWidth)` as
  `.scene-view`, before `.scene-page`, inside the page sheet at z-index -1: over the sheet's glass
  (its `::before` comes first at the same level) and under the words. It is anchored bottom right,
  where the rail stands, so the tower stays over the stall whatever the page's size, and drawn a
  unit to a pixel (a little larger than the page, so its edges never show).
- `.scene-view::after` tints it with the page's own paper (`--solid`): `--view-veil` behind the
  text column (60% after dark, 64% at golden hour, 70% by day, set by `ScenePage` from the hour:
  the day city is pale and the theme's words stay light), thinning to 16% just past the rail's
  edge and 9% at the right. The theme is dark in light mode too (`night: true`), so the tint is
  always dark glass.
- It is redrawn when the hour's look, the page's size or the rail's width changes. It has nothing
  to tap (no `data-poke`); its traffic and beacons pause while typing like the rest of the art.

### How the city is built (`cyberpunk-city.ts`)

- **Depth, back to front:** landmarks in the haze (`landmark`: needle, crown, twin spires), the
  low far shore (`shore`, small blocks with pitched roofs, aerials, domes), haze, the middle
  city's towers, their screens and signs (`ads`), a deck from the stacked tower to the rail's
  building, haze, the low streets in front (`lows`), the mural tower, the stacked tower, traffic,
  the waterfront row, the water, the beacons (drawn last so lifting them lifts nothing else).
- **Designs** (`build(kind, plot, coat, depth)`): `slab` (panels, circuit traces or window grids,
  neon strips), `stepped` (three or four tiers with lit cornices and a spire), `round`
  (cylindrical, curved floor bands, a dome or ringed deck on top), `twin` (two towers and a lit
  bridge), `eaves` (shophouse towers with flared, upturned eaves, lanterns, a pointed roof),
  `block` (flats with balconies) and `dome` (a hall with ribs and a ring of light). `crown` tops
  the towers.
- **Materials and light:** `MATS` holds each hour's building colours (pastels by day, warm at
  golden hour, deep blues and violets after dark), mixed toward the layer's colour by distance
  (`coat`). `SUN` says which side the sun is on and how strongly it lights or shades the side
  faces (none after dark).
- **Perspective:** each tower shows one side face (`flank`), turned toward the vanishing point in
  the middle of the words (`vx`) at eye level (`eye`). Towers are drawn farthest from `vx` first,
  so nearer faces cover the ones behind.
- **Snow** caps roofs, ledges and eaves (`cap`); the view draws no rain (the theme's weather
  falls over the whole window).
- To look at it alone, render `cyberpunkView(paint(look), w, h, rail)` to a PNG for each hour
  (dawn, day, golden, night, midnight) and for a narrow window (about 1040 wide, rail 304: no
  left margin beside the words). It takes about 50 ms at 1600 x 880.

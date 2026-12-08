# The Cyberpunk theme

A city of glass and neon in pixel art, built on the Medieval theme's engine. Read
`medieval-theme.md` first: the pixel engine (`pixel.ts`), how drawings are lit per part of the day,
the `px-*` animations, layering, and how to preview and test all apply here too. This file covers
what the city adds.

Code: `shared/src/scenes/cyberpunk.ts` (all the art), the desktop's `storybook.ts` (taps),
`Scene.css` (`px-beacon`, `px-buzz`, `px-drip`, `px-walk`) and `SceneSkin.css` (the interface).

## 1. The pieces

| Slot | What it is |
|---|---|
| `panel` (sidebar) | The tower. A slim crown with a **ring of light** round it beside the clock (chrome by day, a cyan tube from golden hour with a light running round it), a dome and an antenna with a beacon. The tower steps out at its shoulders below the date into a **shaft of plain dark glass behind the page list**, with a steel column and a narrow column of windows at each edge. The lobby opens onto the street at the foot: a neon sign over the door, a strip of light under the canopy, a vending machine, a planter |
| `rail` (right of the page) | A brick building up the right edge (windows, air conditioners, a vertical neon sign, a screen whose pictures take turns), wires across, and the **noodle stall** at its foot with its cast |
| `floor` | The street along the bottom of the page: lamps, a steaming manhole, a bin, a hydrant, passers-by walking both ways (umbrellas with lit rims in the rain). It keeps the right 170 art pixels for the stall |
| `backdrop` | Three planes of towers in the sky's colours (rows of window glass by day, lit windows after dark), sky bridges, screens with halos, beacons, rooftop tanks and aerials, three traffic lanes |
| `crest` | Two sky lanes of traffic over the tower's crown |
| `overhead` | Two cables sagging across the window with paper lanterns. Nothing hangs lower: signs here covered the page's top bar |
| `perch` | The robot cat (asleep, with a "z", in the small hours) |
| `corner` | A little city: the tower with its ring, the stall, the cat. It is the picture in Settings and the phone's sky card |
| `weather` | Rain straight down in whole pixels (after dark some drops carry a sign's colour); snow drifting |

## 2. The day

| Part | Tower | Stall and cast |
|---|---|---|
| Morning | Rose dawn on the glass; the lobby lit | Shutter half up; the courier stands by her parked bike with a cup; the drone delivers a parcel; the cat sits on the awning |
| Afternoon | Hazy daylight; signs are pale glass | The lunch rush: she eats at the counter, her order box at her feet |
| Golden | Orange glass; the signs and the ring come on | She sits on her bike at the kerb; windows light up |
| Night | Every sign lit, the crown's floors lit, light up the shaft's corners | Lanterns lit; she eats at the counter in the lamplight; the cat on an air conditioner, eyes glowing; the drone flies light |
| Small hours | Fewer windows, a sign stuttering (`px-buzz`) | The shutter down, one lantern, no cook and no courier, the cat asleep on the stall's roof, the drone docked there |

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
- **The ring is the city's light switch** (`p.poke("light")`): a tap puts out every sign, lantern,
  bulb and street lamp marked `p.light`, and it shows its chrome. CSS keeps it from hopping.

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

- **Courier** (or her bike): `flight(...)` with `sceneFlyer("cyberpunk")`. She revs (the boost,
  `.kd-fire`), takes the bike for a lap over the page behind the writing, and parks at the kerb.
  The flyer is `cyberpunkFlyer`, steered by her seat (`CYBERPUNK_FLYER`, through `sceneFlyerBox(id)`).
  Only from the rail. Courier and bike leave the drawing while she is out.
- **Cook:** steam. **Cat:** hearts (a "z" in the small hours). **Drone:** `rise` climbs a pixel at
  a time, hangs, and settles.

## 6. Rules learned while drawing it

- Keep the shaft plain behind the page list: the lit windows are only in the edge columns, dim
  and few (bright marks beside the list read as a scrollbar).
- The ring sits beside the clock, never behind its digits. The shaft starts below the date.
- Nothing from the overhead may reach the page's top bar.
- The rain's tile is 120 pixels wide like the Medieval sheets. A 40-wide tile made it three times
  as dense.
- Special days (`festive`, `bulbs`): a string of bulbs along the awning in the day's colours, and a
  tree, pumpkin, heart, eggs, balloons or a pennant on the counter (and on the sidewalk, and in the
  little city).

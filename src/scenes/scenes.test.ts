import { describe, expect, it } from "vitest";
import { computeSky, themeFor } from "../ambient";
import {
  dayPart,
  SCENES,
  SCENE_CAR,
  sceneBackdrop,
  sceneChase,
  sceneCorner,
  sceneCrest,
  sceneFloor,
  sceneFlyer,
  sceneHasPanel,
  sceneHasView,
  sceneHasWeather,
  sceneLook,
  sceneOf,
  sceneOverhead,
  scenePanel,
  scenePerch,
  sceneRail,
  sceneRailWidth,
  sceneRide,
  sceneView,
  sceneWeather,
  seasonAt,
  type SceneLook,
} from "./index";

type Time = "dawn" | "day" | "golden" | "night" | "midnight";
const at = (envTime: Time, envWeather: "clear" | "rain" | "snow" | "storm", dark: boolean, animated = true, celebration: string | null = null): SceneLook => {
  const sky = computeSky({ envTime, envWeather });
  return sceneLook(sky, themeFor(sky, dark), animated, { celebration });
};

const drawings = (look: SceneLook) =>
  SCENES.flatMap((s) => [
    sceneCorner(s.id, look),
    sceneOverhead(s.id, look, 1200),
    sceneOverhead(s.id, look, 400),
    sceneBackdrop(s.id, look),
    sceneCrest(s.id, look),
    sceneRail(s.id, look, 420),
    sceneRail(s.id, look, 1100),
    sceneFloor(s.id, look, 320),
    sceneFloor(s.id, look, 1500),
    scenePerch(s.id, look),
    ...[scenePanel(s.id, look, 900), scenePanel(s.id, look, 380), sceneWeather(s.id, look, 1440, 900), sceneWeather(s.id, look, 500, 300)].filter((a) => a !== null),
    // The view through the page is a big drawing: here at a small size (the city test draws it full size).
    ...[sceneView(s.id, look, 500, 300, 0)].filter((a) => a !== null),
  ]);

/** Every opened element is closed, in order. */
function balanced(svg: string) {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:"[^"]*"|[^">])*?)(\/?)>/g)) {
    const [, closing, name, , selfClosing] = m;
    if (selfClosing) continue;
    if (closing) {
      if (stack.pop() !== name) return false;
    } else stack.push(name!);
  }
  return stack.length === 0;
}

describe("scenes", () => {
  it("draws well-formed SVG in every light and weather", () => {
    const looks = [at("day", "clear", false), at("night", "clear", true), at("day", "snow", false), at("night", "rain", true), at("day", "rain", true, false), at("night", "storm", false)];
    for (const time of ["dawn", "golden", "midnight"] as const) looks.push(at(time, "clear", true), at(time, "rain", false), at(time, "snow", true, false));
    for (const day of ["christmas", "birthday", "halloween", "valentine", "easter", "new-year"]) looks.push(at("day", "clear", false, true, day), at("night", "snow", true, false, day));
    for (const season of ["spring", "autumn", "winter"] as const) looks.push({ ...at("day", "clear", false), season });
    for (const look of looks) {
      for (const art of drawings(look)) {
        expect(art.svg.startsWith("<svg ")).toBe(true);
        expect(balanced(art.svg)).toBe(true);
        expect(art.svg).not.toMatch(/NaN|undefined|Infinity/);
        expect(art.width).toBeGreaterThan(0);
      }
    }
    // Every theme, every drawing, in 33 looks: give it room when the whole suite runs at once.
  }, 30_000);

  it("turns pictures exactly: every picture's share of its round is whole hundredths of a second", () => {
    let loops = 0;
    for (const look of [at("day", "clear", true), at("night", "rain", true)])
      for (const art of [...drawings(look), ...Object.values(sceneChase("cyberpunk", look)!), ...Object.values(sceneRide("cyberpunk", look)!)])
        for (const m of art.svg.matchAll(/class="lm-px-f([234])" style="animation-delay:-?[\d.]+s;animation-duration:([\d.]+)s"/g)) {
          const share = (Number(m[2]) * 100) / Number(m[1]);
          expect(Math.abs(share - Math.round(share))).toBeLessThan(1e-6);
          loops++;
        }
    expect(loops).toBeGreaterThan(100);
  }, 30_000);

  it("carries animation classes only when animated", () => {
    for (const art of drawings(at("night", "clear", true, false))) expect(art.svg).not.toMatch(/class=|style=/);
    expect(sceneCorner("forest", at("night", "clear", true)).svg).toMatch(/class="lm-/);
  });

  it("answers to the weather and the hour", () => {
    for (const s of SCENES) {
      const day = sceneCorner(s.id, at("day", "clear", false)).svg;
      expect(sceneCorner(s.id, at("night", "clear", false)).svg).not.toBe(day);
    }
    expect(sceneCorner("forest", at("day", "snow", false, false)).svg).not.toBe(sceneCorner("forest", at("day", "clear", false, false)).svg);
    expect(sceneCorner("workstation", at("day", "rain", false, false)).svg.length).toBeGreaterThan(sceneCorner("workstation", at("day", "clear", false, false)).svg.length);
    // Fireflies only come out after dark.
    expect(sceneCorner("forest", at("day", "clear", false)).svg).not.toMatch(/lm-firefly/);
    expect(sceneCorner("forest", at("night", "clear", false)).svg).toMatch(/lm-firefly/);
  });

  it("brings the day, the season and the weather into every theme", () => {
    const plain = at("day", "clear", false, false);
    for (const s of SCENES) {
      expect(sceneRail(s.id, at("day", "clear", false, false, "christmas"), 800).svg).not.toBe(sceneRail(s.id, plain, 800).svg);
      expect(sceneRail(s.id, at("day", "rain", false, false), 800).svg).not.toBe(sceneRail(s.id, plain, 800).svg);
    }
    expect(sceneRail("forest", { ...plain, season: "autumn" }, 800).svg).not.toBe(sceneRail("forest", plain, 800).svg);
    // The diner's board follows the weather; the desk calendar shows the date.
    expect(sceneRail("restaurant", at("day", "rain", false, false), 800).svg).toContain("RAMEN");
    expect(sceneRail("workstation", { ...plain, day: 23, month: 4 }, 900).svg).toMatch(/>MAY<[\s\S]*>23</);
    // Things to poke are marked only where they can be poked.
    expect(sceneRail("workstation", at("day", "clear", false), 800).svg).toMatch(/data-poke="light"/);
    expect(sceneRail("workstation", plain, 800).svg).not.toMatch(/data-poke/);
  });

  it("tells the Medieval ballad through the day", () => {
    const parts = { dawn: "morning", day: "afternoon", golden: "golden", night: "night", midnight: "midnight" } as const;
    const rails = new Map<string, string>();
    for (const [time, part] of Object.entries(parts) as [Time, string][]) {
      const look = at(time, "clear", true);
      expect(dayPart(look)).toBe(part);
      rails.set(part, sceneRail("medieval", look, 900).svg);
    }
    expect(new Set(rails.values()).size).toBe(5);
    // He plays beside the dragon until nightfall; by midnight neither is standing.
    for (const part of ["morning", "afternoon", "golden"]) {
      expect(rails.get(part)).toMatch(/data-actor="knight"/);
      expect(rails.get(part)).toMatch(/data-actor="dragon"/);
    }
    expect(rails.get("golden")).toMatch(/data-actor="dragon"/);
    expect(rails.get("night")).not.toMatch(/data-actor="(knight|dragon)"/);
    expect(rails.get("midnight")).not.toMatch(/data-actor/);
    // The princess is at her window while he plays, and gone after dark.
    expect(scenePanel("medieval", at("golden", "clear", true), 900)!.svg).toMatch(/data-actor="princess"/);
    expect(scenePanel("medieval", at("night", "clear", true), 900)!.svg).not.toMatch(/data-actor="princess"/);
  });

  it("adds a snow day to the ballad without changing where the story is", () => {
    const wounds = /fill="#(b41a20|e0342e|7e0f16)"/;
    for (const time of ["dawn", "day", "golden"] as const) {
      const clear = sceneRail("medieval", at(time, "clear", true), 900).svg;
      const snowy = sceneRail("medieval", at(time, "snow", true), 900).svg;
      // She comes down to build her snowman beside him (and leaves her window).
      expect(clear).not.toMatch(/data-actor="princess"/);
      expect(snowy).toMatch(/data-actor="princess"/);
      expect(scenePanel("medieval", at(time, "snow", true), 900)!.svg).not.toMatch(/data-actor="princess"/);
      expect(sceneCorner("medieval", at(time, "snow", true)).svg).toMatch(/data-actor="princess"/);
      // He keeps his wounds and the dragon its size: only the harp is put down.
      expect(wounds.test(snowy)).toBe(wounds.test(clear));
      expect((snowy.match(/data-actor="dragon"/g) ?? []).length).toBe((clear.match(/data-actor="dragon"/g) ?? []).length);
      expect(snowy).toMatch(/lm-px-f4/);
    }
    expect(wounds.test(sceneRail("medieval", at("day", "snow", true), 900).svg)).toBe(true);
    // After dark nobody builds anything.
    for (const time of ["night", "midnight"] as const) expect(sceneRail("medieval", at(time, "snow", true), 900).svg).not.toMatch(/data-actor="princess"/);
    // Still art shows the finished snowman, so the phone gets it too.
    expect(sceneRail("medieval", at("day", "snow", true, false), 900).svg).not.toMatch(/lm-/);
  });

  it("brings them out to dance in the mud in a storm, without changing where the story is", () => {
    const wounds = /fill="#(b41a20|e0342e|7e0f16)"/;
    const count = (svg: string, who: string) => (svg.match(new RegExp(`data-actor="${who}"`, "g")) ?? []).length;
    for (const time of ["dawn", "day", "golden"] as const) {
      const clear = sceneRail("medieval", at(time, "clear", true), 900).svg;
      const stormy = sceneRail("medieval", at(time, "storm", true), 900).svg;
      // She comes down from her tower to dance with him, and the dragon joins in.
      expect(count(stormy, "princess")).toBe(1);
      expect(count(stormy, "knight")).toBe(1);
      expect(scenePanel("medieval", at(time, "storm", true), 900)!.svg).not.toMatch(/data-actor="princess"/);
      expect(sceneCorner("medieval", at(time, "storm", true)).svg).toMatch(/data-actor="princess"/);
      // His wounds and the dragon stay as the hour has them.
      expect(wounds.test(stormy)).toBe(wounds.test(clear));
      expect(count(stormy, "dragon")).toBe(count(clear, "dragon"));
      expect(stormy).toMatch(/lm-px-f4/);
      expect(stormy).toMatch(/lm-px-splash/);
      // Rain alone doesn't bring them out: only a heavy storm.
      expect(sceneRail("medieval", at(time, "rain", true), 900).svg).not.toMatch(/data-actor="princess"/);
    }
    // After dark nobody dances.
    for (const time of ["night", "midnight"] as const) expect(sceneRail("medieval", at(time, "storm", true), 900).svg).not.toMatch(/data-actor="princess"/);
    // Still art holds one step of the dance.
    expect(sceneRail("medieval", at("day", "storm", true, false), 900).svg).not.toMatch(/lm-/);
  });

  it("fills the sidebar and brings its own rain only where a theme draws them", () => {
    for (const id of ["medieval", "cyberpunk"] as const) {
      expect(sceneHasPanel(id)).toBe(true);
      expect(sceneHasWeather(id)).toBe(true);
      expect(sceneRailWidth(id)).toBe(320);
    }
    // The Workstation's sidebar is a study wall (3.0), with the sky's own weather.
    expect(sceneHasPanel("workstation")).toBe(true);
    for (const id of ["forest", "restaurant"] as const) {
      expect(sceneHasPanel(id)).toBe(false);
      expect(scenePanel(id, at("day", "clear", false), 900)).toBeNull();
    }
    for (const id of ["workstation", "forest", "restaurant"] as const) {
      expect(sceneHasWeather(id)).toBe(false);
      expect(sceneWeather(id, at("day", "rain", false), 1440, 900)).toBeNull();
      expect(sceneRailWidth(id)).toBe(240);
    }
    // The panel is as tall as the sidebar asks; the weather is dry when the sky is.
    const panel = scenePanel("medieval", at("day", "clear", false), 840)!;
    expect([panel.width, panel.height]).toEqual([272, 840]);
    // Under a covered top (the phone's buttons) her window comes down, its arch starting at
    // `clearTop`; with none it stays up beside the desktop's clock.
    const her = (svg: string) => Number(/data-actor="princess" data-at="[\d.]+ ([\d.]+)"/.exec(svg)?.[1]);
    const day = at("day", "clear", true);
    expect(her(scenePanel("medieval", day, 400)!.svg)).toBe(94);
    expect(her(scenePanel("medieval", day, 400, { clearTop: 0 })!.svg)).toBe(94);
    expect(her(scenePanel("medieval", day, 400, { clearTop: 120 })!.svg)).toBe(144);
    expect(her(scenePanel("medieval", day, 400, { clearTop: 119 })!.svg)).toBe(144); // whole pixels of the art
    expect(sceneWeather("medieval", at("day", "clear", false), 1440, 900)).toBeNull();
    // Rain falls with the wind, to the right: the sheet moves right as it moves down.
    const rain = sceneWeather("medieval", at("day", "rain", false), 1440, 900)!.svg;
    for (const m of rain.matchAll(/--dx:(-?[\d.]+)px;--dy:(-?[\d.]+)px/g)) {
      expect(Number(m[1])).toBeGreaterThan(0);
      expect(Number(m[2])).toBeGreaterThan(Number(m[1]));
    }
    expect(rain).toMatch(/lm-px-pour/);
    expect(sceneWeather("medieval", at("day", "snow", false), 1440, 900)!.svg).toMatch(/lm-px-pour/);
  });

  it("tells the city's day, from the shutters going up to the small hours", () => {
    const parts = { dawn: "morning", day: "afternoon", golden: "golden", night: "night", midnight: "midnight" } as const;
    const rails = new Map<string, string>();
    for (const [time, part] of Object.entries(parts) as [Time, string][]) rails.set(part, sceneRail("cyberpunk", at(time, "clear", true), 900).svg);
    expect(new Set(rails.values()).size).toBe(5);
    // The cook works from morning until night; in the small hours the stall is shut, the courier and her car gone.
    for (const part of ["morning", "afternoon", "golden", "night"]) expect(rails.get(part)).toMatch(/data-actor="cook"/);
    expect(rails.get("midnight")).not.toMatch(/data-actor="(cook|courier|car)"|data-mark="car"/);
    // Her car waits at the kerb, marked so the desktop knows where it stands; she stands by it in
    // the morning, eats at the counter in the afternoon and at night, and is at its wheel at golden hour.
    for (const part of ["morning", "afternoon", "golden", "night"]) {
      expect(rails.get(part)).toMatch(/data-actor="car"/);
      expect(rails.get(part)).toMatch(/data-mark="car" x="[\d.-]+" y="[\d.-]+" width="160" height="104"/);
    }
    for (const part of ["morning", "afternoon", "night"]) expect(rails.get(part)).toMatch(/data-actor="courier"/);
    expect(rails.get("golden")).not.toMatch(/data-actor="courier"/);
    // The robot cat and the drone are out at every hour (asleep and docked in the small hours).
    for (const svg of rails.values()) {
      expect(svg).toMatch(/data-actor="cat"/);
      expect(svg).toMatch(/data-actor="drone"/);
    }
    // The signs (and the lanterns) light up from golden hour, and only lit things are switches.
    expect(rails.get("afternoon")).not.toMatch(/lm-light/);
    expect(rails.get("night")).toMatch(/lm-light/);
    // The neon on the brick wall is the city's light switch, at every hour.
    for (const time of ["day", "night"] as const) expect(scenePanel("cyberpunk", at(time, "clear", true), 900)!.svg).toMatch(/data-poke="light"/);
    // The page looks out on the city, with the ringed tower over the stall; nothing in the view
    // answers to a tap (it lies behind the words), and only the city has one.
    expect(sceneHasView("cyberpunk")).toBe(true);
    for (const [time, weather] of [["day", "clear"], ["night", "rain"], ["midnight", "snow"]] as const) {
      const view = sceneView("cyberpunk", at(time, weather, true), 1100, 820, 320)!;
      expect([view.width, view.height]).toEqual([1100, 820]);
      expect(balanced(view.svg)).toBe(true);
      expect(view.svg).not.toMatch(/data-poke|data-actor|NaN|undefined|Infinity/);
    }
    for (const id of ["medieval", "workstation", "forest", "restaurant"] as const) {
      expect(sceneHasView(id)).toBe(false);
      expect(sceneView(id, at("day", "clear", false), 1100, 820, 320)).toBeNull();
    }
    // Her order box sits by her stool only while she eats (it's what the thief snatches), and the
    // door he slips out of is marked at every hour.
    for (const [part, svg] of rails) {
      expect(/data-actor="bag"/.test(svg)).toBe(part === "afternoon" || part === "night");
      expect(svg).toMatch(/data-mark="door"/);
    }
    // The chase is drawn for the city alone: every picture, standing on its bottom middle, well formed.
    const chase = sceneChase("cyberpunk", at("day", "clear", true))!;
    expect(Object.keys(chase).sort()).toEqual(["brawl", "carry", "chase", "cheer", "down", "flee", "run", "sneak"]);
    for (const look of [at("day", "clear", true), at("night", "rain", true), at("midnight", "snow", true, false)])
      for (const sprite of Object.values(sceneChase("cyberpunk", look)!)) {
        expect(sprite.foot).toEqual([sprite.width / 2, sprite.height]);
        expect(balanced(sprite.svg)).toBe(true);
        expect(sprite.svg).not.toMatch(/NaN|undefined|Infinity/);
      }
    for (const sprite of Object.values(chase)) expect(sprite.svg).toMatch(/lm-px-f[234]/);
    expect(sceneChase("medieval", at("day", "clear", true))).toBeNull();
    // Still art (calm motion) shows one picture of each.
    expect(sceneChase("cyberpunk", at("day", "clear", true, false))!.run.svg).not.toMatch(/lm-px/);
    // Its rain falls straight down.
    const rain = sceneWeather("cyberpunk", at("night", "rain", true), 1440, 900)!.svg;
    for (const m of rain.matchAll(/--dx:(-?[\d.]+)px;--dy:(-?[\d.]+)px/g)) {
      expect(Number(m[1])).toBe(0);
      expect(Number(m[2])).toBeGreaterThan(0);
    }
    // Her ride: the car's pictures share one canvas (the size of its mark) and everyone stands on
    // the bottom middle; the flight's boost waits for the desktop. The dragon is the only flyer.
    for (const look of [at("dawn", "clear", true), at("golden", "clear", true), at("night", "rain", true), at("midnight", "snow", true, false)]) {
      const ride = sceneRide("cyberpunk", look)!;
      expect(Object.keys(ride).sort()).toEqual(["closing", "fly", "open", "opening", "parked", "ready", "seated", "stand", "step", "walk"]);
      for (const [piece, sprite] of Object.entries(ride)) {
        expect(sprite.foot).toEqual([sprite.width / 2, sprite.height]);
        expect(balanced(sprite.svg)).toBe(true);
        expect(sprite.svg).not.toMatch(/NaN|undefined|Infinity|data-actor|data-poke/);
        if (piece !== "walk" && piece !== "stand") expect([sprite.width, sprite.height]).toEqual([SCENE_CAR.width, SCENE_CAR.height]);
      }
      expect(ride.fly.svg).toMatch(/class="kd-fire" opacity="0"/);
    }
    expect(sceneRide("cyberpunk", at("golden", "clear", true))!.walk.svg).toMatch(/lm-px-f/);
    expect(sceneRide("cyberpunk", at("golden", "clear", true, false))!.walk.svg).not.toMatch(/lm-px/);
    expect(sceneRide("medieval", at("golden", "clear", true))).toBeNull();
    expect(sceneFlyer("cyberpunk", at("golden", "clear", true))).toBeNull();
    expect(sceneFlyer("medieval", at("golden", "clear", true))!.svg).toMatch(/kd-fire/);
    expect(sceneFlyer("forest", at("golden", "clear", true))).toBeNull();
    // The view's skyline is the same all day: only colours, lights and weather change. Every
    // building (a shaded front standing on the shore) is where it was at noon, after dark too.
    const skyline = (time: Time, weather: "clear" | "rain" | "snow") => {
      const svg = sceneView("cyberpunk", at(time, weather, true), 1600, 880, 300)!.svg;
      const fronts = [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" fill="url\(#/g)].map((m) => m.slice(1).map(Number));
      const count = new Map<number, number>();
      for (const [, y, , h] of fronts) count.set(Math.round(y! + h!), (count.get(Math.round(y! + h!)) ?? 0) + 1);
      const shore = [...count].sort((a, b) => b[1] - a[1])[0]![0];
      return fronts.filter(([, y, , h]) => Math.abs(y! + h! - shore) <= 3).map((f) => f.join(" "));
    };
    const noon = skyline("day", "clear");
    expect(noon.length).toBeGreaterThan(60);
    for (const [time, weather] of [["night", "clear"], ["golden", "clear"], ["day", "rain"], ["midnight", "snow"]] as const) expect(skyline(time, weather)).toEqual(noon);
  });

  it("knows the season by hemisphere, and that the tropics have none", () => {
    const november = new Date(2026, 10, 14).getTime();
    expect(seasonAt(november, 51)).toBe("autumn");
    expect(seasonAt(november, -34)).toBe("spring");
    expect(seasonAt(november, 6)).toBe("summer");
  });

  it("gives every gradient its own id", () => {
    const ids = [...drawings(at("night", "clear", true)).map((a) => a.svg).join("").matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("tints the sky and sets the accent, unless one was picked", () => {
    const sky = computeSky({ envTime: "day", envWeather: "clear" });
    const forest = sceneOf("forest")!;
    const plain = themeFor(sky, false);
    const themed = themeFor(sky, false, null, null, forest);
    expect(themed.accent).toBe(forest.accent[0]);
    expect(themed.skyTop).not.toBe(plain.skyTop);
    expect(themeFor(sky, false, "#d14343", null, forest).accent).toBe(themeFor(sky, false, "#d14343").accent);
    expect(sceneOf(null)).toBeUndefined();
  });
});

describe("the Workstation's study wall", () => {
  it("follows the day: sun on the wall by day, fairy lights after dark, the dog and the desk always", () => {
    const day = scenePanel("workstation", at("day", "clear", true), 900)!.svg;
    const night = scenePanel("workstation", at("night", "clear", true), 900)!.svg;
    for (const svg of [day, night]) {
      expect(svg).toMatch(/data-poke="light"/);
      expect(svg).toMatch(/data-poke="dog"/);
    }
    // The desk stands along the foot with the cat asleep on its books, and no desk lamp.
    const cat = "M190 91.500Q188 78.500 204 77.500";
    const lampArm = "M36 99L29 74L43 57";
    expect(day).toContain(cat);
    expect(day).not.toContain(lampArm);
    expect(sceneCorner("workstation", at("day", "clear", true)).svg).toContain(lampArm); // the corner keeps it
    // The rain brings the umbrella, leaning on the desk.
    const umbrella = "M21 138L33 100";
    expect(scenePanel("workstation", at("day", "rain", true), 900)!.svg).toContain(umbrella);
    expect(day).not.toContain(umbrella);
    // Short sidebars still get the whole wainscot.
    expect(scenePanel("workstation", at("day", "clear", false), 380)!.height).toBe(380);
  });
});

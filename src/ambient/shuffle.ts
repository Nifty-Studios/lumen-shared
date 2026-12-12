// Shuffle (an option among the themes): every so often (a random length between the chosen
// minutes, 10–15 by default) the theme and the weather change at random, from the themes and
// weathers the person picked; the time of day stays as set (the real sun by default). The picks
// come out of a bag: every pairing shows once, in a random order, before any comes round again,
// and the same pairing never shows twice in a row.

import type { EnvWeather, SceneId } from "./environment";

/** A theme in the mix: one of the drawn worlds, or "sky" for just the sky. */
export type ShuffleScene = SceneId | "sky";

export interface ShuffleChoice {
  scenes: ShuffleScene[];
  weathers: EnvWeather[];
  /** How long each pairing stays, in minutes: a random length between the two. */
  minutes: [number, number];
}

export interface ShufflePick {
  scene: SceneId | null;
  weather: EnvWeather;
  /** When the next pairing comes (epoch ms). */
  until: number;
}

/** What the shuffle keeps on the device between picks. */
export interface ShuffleState {
  pick: ShufflePick;
  /** Pairings still to come this round ("scene|weather"). */
  bag: string[];
  /** The choice the bag was filled from, so a new choice starts a new round. */
  of: string;
}

export const SHUFFLE_WEATHERS: EnvWeather[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"];

export const SHUFFLE_INTERVALS: { value: [number, number]; label: string }[] = [
  { value: [5, 10], label: "5–10 min" },
  { value: [10, 15], label: "10–15 min" },
  { value: [20, 30], label: "20–30 min" },
  { value: [45, 60], label: "45–60 min" },
];

const keyOf = (scene: ShuffleScene, weather: EnvWeather) => `${scene}|${weather}`;

/** Every pairing of the chosen themes and weathers (at least one of each: the defaults if none). */
export function shufflePairs(choice: ShuffleChoice): string[] {
  const scenes = choice.scenes.length ? choice.scenes : (["sky"] as ShuffleScene[]);
  const weathers = choice.weathers.length ? choice.weathers : (["live"] as EnvWeather[]);
  return scenes.flatMap((s) => weathers.map((w) => keyOf(s, w)));
}

const choiceKey = (choice: ShuffleChoice) => JSON.stringify([shufflePairs(choice), choice.minutes]);

/** How long the next pairing stays (ms). */
export function shuffleLength(minutes: [number, number], random = Math.random): number {
  const lo = Math.max(1, Math.min(minutes[0], minutes[1]));
  const hi = Math.max(lo, minutes[0], minutes[1]);
  return Math.round((lo + random() * (hi - lo)) * 60_000);
}

function draw(bag: string[], avoid: string | undefined, random: () => number): { key: string; bag: string[] } {
  // Never the same pairing twice in a row (unless it's the only one).
  const options = bag.length > 1 && avoid ? bag.filter((k) => k !== avoid) : bag;
  const key = options[Math.floor(random() * options.length)] ?? bag[0]!;
  return { key, bag: bag.filter((k) => k !== key) };
}

/** The next pairing, now: from the bag, refilled with every pairing when it runs out. */
export function nextShuffle(choice: ShuffleChoice, state: ShuffleState | null, now: number, random = Math.random): ShuffleState {
  const of = choiceKey(choice);
  const all = shufflePairs(choice);
  const fresh = !state || state.of !== of;
  let bag = fresh ? all : state.bag.filter((k) => all.includes(k));
  if (!bag.length) bag = all;
  const previous = state ? keyOf(state.pick.scene ?? "sky", state.pick.weather) : undefined;
  const drawn = draw(bag, previous, random);
  const [scene, weather] = drawn.key.split("|") as [ShuffleScene, EnvWeather];
  return {
    pick: { scene: scene === "sky" ? null : scene, weather, until: now + shuffleLength(choice.minutes, random) },
    bag: drawn.bag,
    of,
  };
}

/** The pairing showing at `now`: the kept one while it lasts and still fits the choice, else the next. */
export function shuffleAt(choice: ShuffleChoice, state: ShuffleState | null, now: number, random = Math.random): ShuffleState {
  if (state && state.of === choiceKey(choice) && now < state.pick.until) return state;
  return nextShuffle(choice, state, now, random);
}

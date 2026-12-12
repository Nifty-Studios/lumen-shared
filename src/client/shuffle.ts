// The shuffle on this device (ambient/shuffle.ts for the picking): the pairing showing now, kept in
// `meta` so reopening Lumen carries on with it until its time is up, and a timer that moves on to
// the next one. Device-local like the settings; it never syncs.

import { eq } from "drizzle-orm";
import { meta } from "../schema/client";
import type { LumenSettings } from "../ambient/environment";
import { nextShuffle, shuffleAt, type ShuffleChoice, type ShufflePick, type ShuffleState } from "../ambient/shuffle";
import type { LumenDb } from "./driver";
import type { SettingsApi } from "./settings";

const KEY = "shuffle";

const choiceOf = (s: LumenSettings): ShuffleChoice => ({ scenes: s.shuffleScenes, weathers: s.shuffleWeathers, minutes: s.shuffleMinutes });

export function createShuffle(db: LumenDb, settings: SettingsApi) {
  let state: ShuffleState | null = null;
  let loaded = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<(pick: ShufflePick | null) => void>();

  const save = async (next: ShuffleState) => {
    state = next;
    const value = JSON.stringify(next);
    await db.insert(meta).values({ key: KEY, value }).onConflictDoUpdate({ target: meta.key, set: { value } });
  };
  const tell = () => {
    const pick = current();
    for (const l of listeners) l(pick);
  };
  const current = (): ShufflePick | null => (settings.getSettings().shuffle && state ? state.pick : null);

  /** Brings the pick up to date and sets the timer for the next one. */
  const refresh = async (force = false) => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    const s = settings.getSettings();
    if (!loaded) {
      loaded = true;
      const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
      try {
        state = row ? (JSON.parse(row.value) as ShuffleState) : null;
      } catch {
        state = null;
      }
    }
    if (!s.shuffle) return tell();
    const now = Date.now();
    const next = force ? nextShuffle(choiceOf(s), state, now) : shuffleAt(choiceOf(s), state, now);
    if (next !== state) await save(next);
    tell();
    // Timers can't wait longer than ~24 days, and a sleeping computer wakes late: check again then.
    timer = setTimeout(() => void refresh(), Math.min(2 ** 31 - 1, Math.max(1000, next.pick.until - Date.now() + 50)));
  };

  // Settings that change the mix (or turn it on and off) start from them straight away.
  let last = "";
  settings.onSettings((s) => {
    const key = JSON.stringify([s.shuffle, s.shuffleScenes, s.shuffleWeathers, s.shuffleMinutes]);
    if (key === last) return;
    last = key;
    void refresh();
  });

  return {
    /** Starts it (after the settings are loaded). */
    start: () => refresh(),
    /** The pairing showing now, or null when the shuffle is off. */
    current,
    /** Moves on to the next pairing now. */
    skip: () => refresh(true),
    /** Calls back with each new pairing (null when the shuffle is turned off). */
    onChange(listener: (pick: ShufflePick | null) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

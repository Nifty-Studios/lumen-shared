// The person's profile: their birthday (which the calendar celebrates) and what they use
// Lumen for (the first-run question: tasks, notes, writing). Kept on the device in `meta` (so
// it works offline and signed out) and on the account (so every device knows it). A change
// made offline waits as pending and goes up on the next sync.

import { eq } from "drizzle-orm";
import { modeOn, type Modes, type ProfileChange } from "../account";
import { isBirthday } from "../calendar";
import { meta } from "../schema/client";
import type { AccountApi } from "./account";
import type { LumenDb } from "./driver";

export type { Modes, Mode } from "../account";
export { modeOn } from "../account";

const KEY = "profile";
/** "Not now" asks again after this long. */
const ASK_AGAIN = 60 * 86_400_000;

/** What someone who used Lumen before 2.0 had: notes (and the to-dos inside them). */
export const LEGACY_MODES: Modes = { tasks: true, notes: true, writing: false };

interface Saved {
  /** Whose profile this is (undefined: set while signed out, adopted by the next account). */
  owner?: string | undefined;
  birthday: string | null;
  /** The birthday changed here and hasn't reached the account yet. */
  pending: boolean;
  /** Asked for the birthday: when, and whether they said never. */
  askedAt?: number | undefined;
  never?: boolean | undefined;
  /** null: not answered yet. */
  modes?: Modes | null | undefined;
  modesPending?: boolean | undefined;
}

const MODES = ["tasks", "notes", "writing", "documents", "reading"] as const;
const sameModes = (a: Modes | null | undefined, b: Modes | null | undefined) => (!!a && !!b ? MODES.every((m) => modeOn(a, m) === modeOn(b, m)) : !a && !b);

export function createProfile(db: LumenDb, account: AccountApi) {
  let state: Saved = { birthday: null, pending: false, modes: null };
  const listeners = new Set<() => void>();
  const set = (next: Saved) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const save = () =>
    db
      .insert(meta)
      .values({ key: KEY, value: JSON.stringify(state) })
      .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(state) } });

  // Another account signed in: its birthday and choices aren't this one's.
  account.onChange(() => {
    const me = account.current?.user.id;
    if (me && state.owner && state.owner !== me) set({ birthday: null, pending: false, modes: null });
  });

  async function flush() {
    const me = account.current?.user.id;
    if (!me) return;
    try {
      // Set while signed out (no owner yet): the account adopts it, unless it already has its own.
      const adopt = !state.owner;
      const change: ProfileChange = {};
      if (state.pending || (adopt && state.birthday)) change.birthday = state.birthday;
      if (state.modesPending) change.modes = state.modes ?? null;
      let res = Object.keys(change).length ? await account.setProfile(change) : await account.profile();
      if (adopt && !res.modes && state.modes && !state.modesPending) res = await account.setProfile({ modes: state.modes });
      const modes = res.modes === undefined ? (state.modes ?? null) : (res.modes ?? (adopt ? (state.modes ?? null) : null));
      set({ ...state, owner: me, birthday: res.birthday, pending: false, modes, modesPending: false });
      await save();
    } catch {
      // Offline, or a server from before profiles: keep what's here and try again later.
    }
  }

  return {
    async load() {
      const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
      try {
        if (row) set({ birthday: null, pending: false, modes: null, ...(JSON.parse(row.value) as Partial<Saved>) });
      } catch {}
    },
    /** "MM-DD" or "YYYY-MM-DD", or null. */
    birthday: () => state.birthday,
    async setBirthday(birthday: string | null) {
      if (birthday !== null && !isBirthday(birthday)) throw new Error("That doesn't look like a date.");
      set({ ...state, birthday, pending: true, askedAt: Date.now() });
      await save();
      await flush();
    },
    /** Should the app ask for the birthday now? */
    shouldAsk: () => !state.birthday && !state.never && (!state.askedAt || Date.now() - state.askedAt > ASK_AGAIN),
    /** They answered "Not now" (`never`: don't ask again). */
    async skipAsking(never = false) {
      set({ ...state, askedAt: Date.now(), never });
      await save();
    },

    /** What Lumen is used for, or null before the first-run question is answered. */
    modes: (): Modes | null => state.modes ?? null,
    async setModes(modes: Modes) {
      if (!MODES.some((m) => modeOn(modes, m))) throw new Error("Pick at least one.");
      if (sameModes(modes, state.modes) && !state.modesPending) return;
      // Every answer is written out, so the defaults for older answers never decide a new one.
      set({ ...state, modes: { tasks: modes.tasks, notes: modes.notes, writing: modes.writing, documents: modeOn(modes, "documents"), reading: modeOn(modes, "reading") }, modesPending: true });
      await save();
      await flush();
    },

    onChange(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Sends an offline change, else fetches the account's profile. */
    sync: flush,
  };
}

export type ProfileApi = ReturnType<typeof createProfile>;

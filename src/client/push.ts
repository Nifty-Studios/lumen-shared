// Push to this device (Android, through FCM): the app hands over the token the system gave it,
// and it goes to the server with the signed-in session, so notices reach the phone while
// Lumen is closed. Kept in `meta` so a token given offline (or before signing in) is sent later.
// Desktop doesn't push: it stays running in the tray instead.

import { eq } from "drizzle-orm";
import { meta } from "../schema/client";
import type { AccountApi } from "./account";
import type { LumenDb } from "./driver";

const KEY = "push";

interface Saved {
  platform?: "android" | "ios" | undefined;
  token?: string | undefined;
  /** "<user>:<device>:<token>" last sent, so it's sent once per account, device and token. */
  sent?: string | undefined;
}

export function createPush(db: LumenDb, account: AccountApi, deviceId: () => string) {
  let state: Saved = {};
  let loaded: Promise<void> | undefined;
  const load = () =>
    (loaded ??= (async () => {
      const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
      try {
        state = row ? (JSON.parse(row.value) as Saved) : {};
      } catch {
        state = {};
      }
    })());
  const save = () =>
    db
      .insert(meta)
      .values({ key: KEY, value: JSON.stringify(state) })
      .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(state) } });

  const stamp = () => `${account.current?.user.id}:${deviceId()}:${state.token}`;

  /** Sends the token if this account hasn't had it from this device yet. */
  async function flush() {
    await load();
    if (!account.current || !account.available || !state.token || !state.platform) return;
    if (state.sent === stamp()) return;
    await account.setPush({ platform: state.platform, token: state.token, device_id: deviceId() });
    state.sent = stamp();
    await save();
  }

  account.onChange(() => void flush().catch(() => {}));

  return {
    flush: () => flush().catch(() => {}),
    /** The token the system gave this app (it may change; call again when it does). */
    async register(token: string, platform: "android" | "ios") {
      await load();
      if (state.token !== token || state.platform !== platform) {
        state = { ...state, token, platform };
        await save();
      }
      await flush().catch(() => {});
    },
    /** Before signing out: the session stops pushing to this phone. */
    async unregister() {
      await load();
      if (account.current && state.sent) await account.setPush(null).catch(() => {});
      state.sent = undefined;
      await save();
    },
  };
}

export type PushApi = ReturnType<typeof createPush>;

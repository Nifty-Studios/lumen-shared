// The account on this device: who is signed in (the session token lives in `meta`, which is
// device-local and never synced), what they can access, the reminder for people who chose
// "Later" at first launch, and the server calls for sharing.

import { eq, inArray } from "drizzle-orm";
import {
  channelListSchema,
  authResponseSchema,
  dictionarySchema,
  friendListSchema,
  meSchema,
  notificationListSchema,
  peopleSchema,
  profileSchema,
  type ChannelList,
  type Friend,
  type InviteRequest,
  type LumenNotification,
  type Me,
  type Person,
  type ProfileChange,
  type PushRegistration,
  type User,
} from "../account";
import { meta } from "../schema/client";
import type { LumenDb } from "./driver";

export interface ServerConfig {
  /** e.g. https://lumen-sync.fly.dev */
  url: string;
  /** Shown in the account's device list, e.g. "Windows desktop". */
  deviceName: string;
  /** The shared token from before accounts, to claim workspaces stored back then. */
  legacyToken?: string | undefined;
  fetch?: typeof fetch;
}

export interface Account {
  user: User;
  token: string;
}

export type Access = Omit<Me, "user">;

const KEYS = { account: "account", previous: "previous_account", access: "access", skipped: "auth_skipped", remindAt: "auth_remind_at" } as const;
const REMIND_EVERY = 3 * 86_400_000;

/** A failed account call, with a message fit to show as is. */
export class AccountError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server couldn't be reached. */
    readonly status: number,
  ) {
    super(message);
  }
}

export function createAccount(db: LumenDb, server: ServerConfig | undefined) {
  let account: Account | undefined;
  /** Signed out, but the device still holds this account's notes (and unsent changes). */
  let previous: Account | undefined;
  let access: Access = { spaces: [], pages: [] };
  let skipped = false;
  let remindAt = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const save = (key: string, value: unknown) =>
    db
      .insert(meta)
      .values({ key, value: JSON.stringify(value) })
      .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(value) } });

  async function load() {
    const rows = await db.select().from(meta).where(inArray(meta.key, Object.values(KEYS)));
    const get = (key: string) => {
      const raw = rows.find((r) => r.key === key)?.value;
      return raw === undefined ? undefined : JSON.parse(raw);
    };
    account = get(KEYS.account);
    previous = get(KEYS.previous);
    access = get(KEYS.access) ?? { spaces: [], pages: [] };
    skipped = get(KEYS.skipped) ?? false;
    remindAt = get(KEYS.remindAt) ?? 0;
  }

  async function request<T>(path: string, init: RequestInit & { token?: string; schema?: { parse: (x: unknown) => T } } = {}): Promise<T> {
    if (!server) throw new AccountError("Sync isn't set up in this build.", 0);
    const { token, schema, headers, ...rest } = init;
    let res: Response;
    try {
      res = await (server.fetch ?? fetch)(server.url.replace(/\/+$/, "") + path, {
        ...rest,
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      });
    } catch {
      throw new AccountError("Can't reach Lumen's server. Check your connection and try again.", 0);
    }
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    if (!res.ok) throw new AccountError(typeof body?.error === "string" ? body.error : `Something went wrong (${res.status}).`, res.status);
    return schema ? schema.parse(body) : (body as T);
  }

  const authed = <T>(path: string, init: RequestInit & { schema?: { parse: (x: unknown) => T } } = {}) => {
    if (!account) throw new AccountError("Sign in first.", 401);
    return request<T>(path, { ...init, token: account.token });
  };

  /** Raw bytes to or from the server (files), with the same errors as `request`. */
  async function bytes(path: string, init: RequestInit = {}): Promise<Response> {
    if (!server) throw new AccountError("Sync isn't set up in this build.", 0);
    if (!account) throw new AccountError("Sign in first.", 401);
    let res: Response;
    try {
      res = await (server.fetch ?? fetch)(server.url.replace(/\/+$/, "") + path, { ...init, headers: { authorization: `Bearer ${account.token}`, ...init.headers } });
    } catch {
      throw new AccountError("Can't reach Lumen's server. Check your connection and try again.", 0);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: unknown };
      throw new AccountError(typeof body?.error === "string" ? body.error : `Something went wrong (${res.status}).`, res.status);
    }
    return res;
  }

  const authenticate = (path: "/auth/signup" | "/auth/login", input: object) =>
    request(path, { method: "POST", body: JSON.stringify({ ...input, device_name: server?.deviceName ?? "Lumen" }), schema: authResponseSchema });

  const people = (path: string, method = "GET", body?: unknown) =>
    authed(path, { method, schema: peopleSchema, ...(body ? { body: JSON.stringify(body) } : {}) }).then((r) => r.people as Person[]);

  return {
    load,
    get current() {
      return account;
    },
    get access() {
      return access;
    },
    onChange(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Whether this build talks to a server at all. */
    available: !!server,

    /** The account whose notes are on this device while nobody is signed in. */
    get previous() {
      return previous;
    },
    /** Checks credentials and starts a session, without making it this device's account yet. */
    signUp: (input: { email: string; password: string; name: string }) => authenticate("/auth/signup", input),
    logIn: (input: { email: string; password: string }) => authenticate("/auth/login", input),
    /** Makes a session this device's account (the caller has made the local data theirs). */
    async adopt(next: Account) {
      account = next;
      previous = undefined;
      skipped = false;
      await db.batch([save(KEYS.account, next), save(KEYS.skipped, false)]);
      await db.delete(meta).where(eq(meta.key, KEYS.previous));
      emit();
    },
    /** Ends a session on the server (best effort). */
    revoke: (token: string) => request("/auth/logout", { method: "POST", token }).catch(() => {}),
    /**
     * Signs out but keeps the notes here, usable offline. The session is kept too, only to
     * send this account's unsent changes if someone else signs in later.
     */
    async signOutLocally() {
      if (!account) return;
      previous = account;
      account = undefined;
      access = { spaces: [], pages: [] };
      skipped = true;
      remindAt = Date.now() + REMIND_EVERY;
      await db.batch([save(KEYS.previous, previous), save(KEYS.skipped, true), save(KEYS.remindAt, remindAt)]);
      await db.delete(meta).where(inArray(meta.key, [KEYS.account, KEYS.access]));
      emit();
    },
    /** Forgets the previous account entirely (its session ends). */
    async forgetPrevious() {
      if (previous) await request("/auth/logout", { method: "POST", token: previous.token }).catch(() => {});
      previous = undefined;
      await db.delete(meta).where(eq(meta.key, KEYS.previous));
    },
    /**
     * Deletes the account on the server for good (its password confirms it): its workspaces,
     * shares, friends, notifications, words and files. Then forgets it here; the notes on this
     * device are left for the caller to keep or clear.
     */
    async deleteAccount(password: string) {
      await authed("/auth/delete-account", { method: "POST", body: JSON.stringify({ password }) });
      account = undefined;
      previous = undefined;
      access = { spaces: [], pages: [] };
      skipped = true;
      remindAt = Date.now() + REMIND_EVERY;
      await db.batch([save(KEYS.skipped, true), save(KEYS.remindAt, remindAt)]);
      await db.delete(meta).where(inArray(meta.key, [KEYS.account, KEYS.access, KEYS.previous]));
      emit();
    },
    /** The server said the session is no longer valid (signed out elsewhere, or expired). */
    async expire() {
      account = undefined;
      await db.delete(meta).where(eq(meta.key, KEYS.account));
      emit();
    },

    /** Fetches what this account can access. Returns what was gained and lost since last time. */
    async refreshAccess() {
      const me = await authed("/me", { schema: meSchema });
      const before = scopes(access);
      access = { spaces: me.spaces, pages: me.pages };
      if (account && (account.user.name !== me.user.name || account.user.email !== me.user.email)) account = { ...account, user: me.user };
      await db.batch([save(KEYS.access, access), ...(account ? [save(KEYS.account, account)] : [])]);
      const after = scopes(access);
      emit();
      return {
        gained: [...after].filter((s) => !before.has(s)),
        lost: [...before].filter((s) => !after.has(s)),
      };
    },
    /** Workspaces stored before accounts existed become this account's (needs the old token). */
    async claimLegacy() {
      if (!server?.legacyToken || !account) return 0;
      const res = await authed<{ claimed: number }>("/auth/claim-legacy", { method: "POST", headers: { "x-legacy-token": server.legacyToken } });
      return res.claimed;
    },

    // "Later" at first launch, and the reminder after.
    get skipped() {
      return skipped;
    },
    async skip() {
      skipped = true;
      remindAt = Date.now() + REMIND_EVERY;
      await db.batch([save(KEYS.skipped, true), save(KEYS.remindAt, remindAt)]);
      emit();
    },
    reminderDue: () => !account && skipped && !!server && Date.now() >= remindAt,
    async snoozeReminder() {
      remindAt = Date.now() + REMIND_EVERY;
      await save(KEYS.remindAt, remindAt);
      emit();
    },

    // Sharing.
    members: (spaceId: string) => people(`/spaces/${spaceId}/members`),
    invite: (spaceId: string, invite: InviteRequest) => people(`/spaces/${spaceId}/members`, "POST", invite),
    removeMember: (spaceId: string, email: string) => people(`/spaces/${spaceId}/members`, "DELETE", { email }),
    pageShares: (pageId: string) => people(`/pages/${pageId}/shares`),
    sharePage: (pageId: string, invite: { email: string; role: "editor" | "viewer"; title?: string }) => people(`/pages/${pageId}/shares`, "POST", invite),
    unsharePage: (pageId: string, email: string) => people(`/pages/${pageId}/shares`, "DELETE", { email }),

    // Notifications (shares, friend requests), newest first.
    notifications: () => authed("/notifications?v=3", { schema: notificationListSchema }).then((r) => r.notifications as LumenNotification[]),
    /** Marks these notifications read, or all of them. */
    markRead: (ids?: string[]) => authed("/notifications/read", { method: "POST", body: JSON.stringify(ids ? { ids } : {}) }),
    clearNotifications: () => authed("/notifications", { method: "DELETE" }),
    /** Gives this session a push token (null takes it away). */
    setPush: (registration: PushRegistration | null) =>
      authed("/push", registration ? { method: "POST", body: JSON.stringify(registration) } : { method: "DELETE" }),

    // Friends: people you share with often. A request waits until the other person accepts.
    friends: () => authed("/friends", { schema: friendListSchema }).then((r) => r.friends as Friend[]),
    addFriend: (email: string) => authed("/friends", { method: "POST", body: JSON.stringify({ email }), schema: friendListSchema }).then((r) => r.friends as Friend[]),
    acceptFriend: (id: string) => authed(`/friends/${id}/accept`, { method: "POST", schema: friendListSchema }).then((r) => r.friends as Friend[]),
    /** Declines a request, cancels one you sent, or unfriends. */
    removeFriend: (id: string) => authed(`/friends/${id}`, { method: "DELETE", schema: friendListSchema }).then((r) => r.friends as Friend[]),

    // Reading channels (see channels.ts, which keeps the last list on the device).
    channels: () => authed("/channels", { schema: channelListSchema }) as Promise<ChannelList>,
    channelCall: (path: string, body?: unknown) =>
      authed<unknown>(`/channels${path}`, { method: "POST", body: JSON.stringify(body ?? {}) }),

    // The personal dictionary (see dictionary.ts, which keeps a copy on the device).
    dictionary: () => authed("/dictionary", { schema: dictionarySchema }),
    changeDictionary: (change: { add?: string[]; remove?: string[]; define?: { word: string; meaning: string }[] }) =>
      authed("/dictionary", { method: "POST", body: JSON.stringify(change), schema: dictionarySchema }),

    // The profile: the birthday and what Lumen is used for (see profile.ts).
    profile: () => authed("/profile", { schema: profileSchema }),
    /** Fields left out stay as they are. */
    setProfile: (profile: ProfileChange) => authed("/profile", { method: "POST", body: JSON.stringify(profile), schema: profileSchema }),

    // Files (see files.ts): the bytes of opened documents, images and research files.
    uploadFile: (meta: { id: string; spaceId: string; blockId: string; name: string; type: string }, data: Uint8Array) =>
      bytes(`/files/${meta.id}?${new URLSearchParams({ space_id: meta.spaceId, block_id: meta.blockId, name: meta.name, type: meta.type })}`, {
        method: "POST",
        body: data as unknown as ArrayBuffer,
        headers: { "content-type": "application/octet-stream" },
      }).then(() => undefined),
    downloadFile: (id: string) => bytes(`/files/${id}`).then(async (r) => new Uint8Array(await r.arrayBuffer())),

    // AI connection links (MCP): each is a private URL to paste into Claude or another assistant.
    aiLinks: () => authed<{ links: { id: string; created_at: number; last_used_at: number }[] }>("/auth/ai-links").then((r) => r.links),
    createAiLink: () => authed<{ url: string }>("/auth/ai-links", { method: "POST" }).then((r) => r.url),
    revokeAiLink: (id: string) => authed(`/auth/ai-links/${id}`, { method: "DELETE" }),
  };
}

const scopes = (a: Access) => new Set([...a.spaces.map((s) => `space:${s.id}`), ...a.pages.map((p) => `page:${p.id}`)]);

export type AccountApi = ReturnType<typeof createAccount>;

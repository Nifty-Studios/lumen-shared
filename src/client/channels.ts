// Reading channels on the device: friends reading one book together (see server channels.ts).
// The last list is kept in `meta` so the Friends place opens offline. Progress goes out at most
// every few seconds per channel; the theme ("look") goes out only when it changes.

import { eq } from "drizzle-orm";
import type { Channel, ChannelList, ChannelLook, ChannelMember, ReadingStats } from "../account";
import { meta } from "../schema/client";
import type { AccountApi } from "./account";
import type { LumenDb } from "./driver";

const KEY = "channels";
const PROGRESS_EVERY = 4000;
const EMPTY_STATS: ReadingStats = { together: 0, finished: 0, friends: [] };

/** The open channel this person reads (or is invited to read) this book in. */
export function channelFor(channels: readonly Channel[], pageId: string, me: string | undefined): Channel | undefined {
  if (!me) return undefined;
  const open = channels.filter((c) => c.page_id === pageId && !c.closed_at);
  const status = (c: Channel) => c.members.find((m) => m.user.id === me)?.status;
  return open.find((c) => status(c) === "joined") ?? open.find((c) => status(c) === "invited");
}

export const memberOf = (channel: Channel, userId: string | undefined): ChannelMember | undefined =>
  channel.members.find((m) => m.user.id === userId);

/** The people in it now (invited or reading), the starter first. */
export const activeMembers = (channel: Channel) =>
  channel.members.filter((m) => m.status !== "left").sort((a, b) => Number(b.user.id === channel.owner_id) - Number(a.user.id === channel.owner_id));

/**
 * The theme to show this person while they read the book in this channel, or undefined to keep
 * their own: they joined, they follow it, it's someone else's, and that person has sent one.
 */
export function followedLook(channel: Channel | undefined, me: string | undefined): ChannelLook | undefined {
  if (!channel || channel.closed_at || !me || channel.theme_from === me) return undefined;
  const own = memberOf(channel, me);
  if (own?.status !== "joined" || !own.follow) return undefined;
  return channel.look ?? undefined;
}

/** Whether this person's theme is the channel's (so their device sends it while reading). */
export const sharesTheme = (channel: Channel | undefined, me: string | undefined) =>
  !!channel && !channel.closed_at && !!me && channel.theme_from === me && memberOf(channel, me)?.status === "joined";

export function createChannels(db: LumenDb, account: AccountApi) {
  let state: { owner?: string | undefined; channels: Channel[]; stats: ReadingStats } = { channels: [], stats: EMPTY_STATS };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const me = () => account.current?.user.id;
  const save = () => {
    const value = JSON.stringify(state);
    return db.insert(meta).values({ key: KEY, value }).onConflictDoUpdate({ target: meta.key, set: { value } });
  };

  async function load() {
    const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
    try {
      const saved = row ? (JSON.parse(row.value) as typeof state) : undefined;
      if (saved?.owner && saved.owner === me()) state = { owner: saved.owner, channels: saved.channels ?? [], stats: saved.stats ?? EMPTY_STATS };
    } catch {}
    emit();
  }

  account.onChange(() => {
    if (state.owner && state.owner !== me()) {
      state = { channels: [], stats: EMPTY_STATS };
      emit();
    }
  });

  async function take(list: ChannelList) {
    state = { owner: me(), channels: list.channels, stats: list.stats };
    emit();
    await save();
  }

  async function refresh() {
    if (!me()) return;
    await take(await account.channels());
  }

  /** A call that changes something, then the fresh list (the server answers most with it). */
  async function act(path: string, body?: unknown) {
    const res = (await account.channelCall(path, body)) as Partial<ChannelList>;
    if (res && Array.isArray(res.channels) && res.stats) await take(res as ChannelList);
    else await refresh().catch(() => {});
  }

  // Progress: the newest value per channel, sent at most every PROGRESS_EVERY ms.
  const pending = new Map<string, { progress: number; position?: string; finished?: boolean }>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastSent = new Map<string, number>();
  function flushProgress(id: string) {
    timers.delete(id);
    const body = pending.get(id);
    if (!body) return;
    pending.delete(id);
    lastSent.set(id, Date.now());
    account.channelCall(`/${id}/progress`, body).catch(() => {});
  }

  const looks = new Map<string, string>();

  return {
    load,
    refresh: () => refresh().catch(() => {}),
    get list() {
      return state.channels;
    },
    get stats() {
      return state.stats;
    },
    /** Invites waiting for an answer. */
    invites: () => state.channels.filter((c) => !c.closed_at && memberOf(c, me())?.status === "invited"),
    forPage: (pageId: string) => channelFor(state.channels, pageId, me()),
    onChange(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Starts reading this book with friends (or invites them to the channel you already started). */
    async start(pageId: string, title: string, friends: string[]): Promise<Channel | undefined> {
      const res = (await account.channelCall("", { page_id: pageId, title: title.trim() || "Untitled", friends })) as ChannelList & { channel?: Channel };
      await take(res);
      return res.channel;
    },
    invite: (id: string, friends: string[]) => act(`/${id}/invite`, { friends }),
    join: (id: string) => act(`/${id}/join`),
    /** Declines an invite, or leaves (the person who started it closes it for everyone). */
    leave: (id: string) => act(`/${id}/leave`),
    follow: (id: string, follow: boolean) => act(`/${id}/follow`, { follow }),
    suggest: (id: string, on: boolean) => act(`/${id}/suggest`, { on }),
    /** The starter picks whose theme everyone sees (approving a suggestion, or their own again). */
    useThemeOf: (id: string, userId: string) => act(`/${id}/theme`, { from: userId }),

    /** Where this person is in the book; sent soon, and at once when they finish. */
    progress(id: string, body: { progress: number; position?: string; finished?: boolean }) {
      const rounded = { ...body, progress: Math.round(Math.min(1, Math.max(0, body.progress)) * 1000) / 1000 };
      pending.set(id, { ...pending.get(id), ...rounded, ...(pending.get(id)?.finished ? { finished: true } : {}) });
      if (body.finished) return flushProgress(id);
      if (timers.has(id)) return;
      const wait = Math.max(0, PROGRESS_EVERY - (Date.now() - (lastSent.get(id) ?? 0)));
      timers.set(id, setTimeout(() => flushProgress(id), wait));
    },

    /** The sharer's theme right now; sent only when it changed. */
    shareLook(id: string, look: ChannelLook) {
      const key = JSON.stringify(look);
      if (looks.get(id) === key) return;
      looks.set(id, key);
      account.channelCall(`/${id}/look`, { look }).catch(() => looks.delete(id));
    },

    reset() {
      state = { channels: [], stats: EMPTY_STATS };
      looks.clear();
      emit();
    },
  };
}

export type ChannelsApi = ReturnType<typeof createChannels>;

/**
 * The look the sharer's device sends: their theme and weather as they see them now. Live weather
 * goes out as the weather it is right now, so friends see the same rain, not their own sky.
 */
export function lookNow(
  own: { scene: string | null; envWeather: string; envTime: string; shuffle: boolean },
  sky: { storm: boolean; precip: string; fog: number; clouds: number },
): ChannelLook {
  const weather =
    own.envWeather !== "live"
      ? own.envWeather
      : sky.storm
        ? "storm"
        : sky.precip === "snow"
          ? "snow"
          : sky.precip !== "none"
            ? "rain"
            : sky.fog > 0.4
              ? "fog"
              : sky.clouds > 0.55
                ? "cloudy"
                : "clear";
  return { scene: own.scene, weather, time: own.envTime, shuffle: own.shuffle };
}

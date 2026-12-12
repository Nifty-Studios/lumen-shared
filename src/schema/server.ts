// SQLite schema for the sync server. The server is a relay: it stores ops and serves them
// back by sequence number, and never merges records itself. To enforce who may read and write
// what, it also keeps accounts, memberships and a small registry of where each record lives.

import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { Json, TableName } from "../model";
import type { NotificationKind, PageRole, SpaceRole } from "../account";

export const server_ops = sqliteTable(
  "server_ops",
  {
    /** Pull cursor. */
    seq: integer().primaryKey({ autoIncrement: true }),
    id: text().notNull().unique(),
    table_name: text().$type<TableName>().notNull(),
    record_id: text().notNull(),
    path: text({ mode: "json" }).$type<string[]>().notNull(),
    value: text({ mode: "json" }).$type<Json>(),
    hlc: text().notNull(),
    device_id: text().notNull(),
    received_at: integer().notNull(),
    /** The workspace the record belongs to (null only for ops stored before accounts existed). */
    space_id: text(),
  },
  (t) => [index("server_ops_device_idx").on(t.device_id, t.seq), index("server_ops_space_idx").on(t.space_id, t.seq)],
);

export const users = sqliteTable("users", {
  id: text().primaryKey(),
  /** Lowercased. */
  email: text().notNull().unique(),
  name: text().notNull(),
  password_hash: text().notNull(),
  created_at: integer().notNull(),
  /** "MM-DD" or "YYYY-MM-DD" (see account.ts profileSchema); null = not given. */
  birthday: text(),
  /** {tasks, notes, writing, documents?, reading?} (see account.ts modesSchema); null = not asked yet. */
  modes: text({ mode: "json" }).$type<{ tasks: boolean; notes: boolean; writing: boolean; documents?: boolean | undefined; reading?: boolean | undefined }>(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text().primaryKey(),
    user_id: text().notNull(),
    /** sha256 of the bearer token; the token itself is never stored. */
    token_hash: text().notNull().unique(),
    device_name: text().notNull(),
    created_at: integer().notNull(),
    last_seen_at: integer().notNull(),
    /** Push to this session's phone (FCM on Android): the token, and the device id it belongs
     * to, so a device already connected live isn't pushed as well. */
    push_platform: text(),
    push_token: text(),
    push_device: text(),
  },
  (t) => [index("sessions_user_idx").on(t.user_id)],
);

export const space_members = sqliteTable(
  "space_members",
  {
    space_id: text().notNull(),
    user_id: text().notNull(),
    role: text().$type<SpaceRole>().notNull(),
    added_at: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.space_id, t.user_id] }), index("space_members_user_idx").on(t.user_id)],
);

/** A page (and everything under it) shared with someone who isn't a member of its workspace. */
export const page_shares = sqliteTable(
  "page_shares",
  {
    page_id: text().notNull(),
    user_id: text().notNull(),
    space_id: text().notNull(),
    role: text().$type<PageRole>().notNull(),
    added_at: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.page_id, t.user_id] }), index("page_shares_user_idx").on(t.user_id)],
);

/** Access for an email address without an account yet; granted when it signs up or logs in. */
export const invites = sqliteTable(
  "invites",
  {
    id: text().primaryKey(),
    email: text().notNull(),
    kind: text().$type<"space" | "page">().notNull(),
    target_id: text().notNull(),
    space_id: text().notNull(),
    role: text().$type<SpaceRole>().notNull(),
    invited_by: text().notNull(),
    created_at: integer().notNull(),
    /** The page or workspace name when invited, for the notification. */
    title: text(),
  },
  (t) => [index("invites_email_idx").on(t.email), index("invites_target_idx").on(t.target_id)],
);

/** Something to tell a person: a share, a friend request. Kept until they clear it. */
export const notifications = sqliteTable(
  "notifications",
  {
    id: text().primaryKey(),
    user_id: text().notNull(),
    kind: text().$type<NotificationKind>().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    actor_id: text(),
    page_id: text(),
    space_id: text(),
    friendship_id: text(),
    channel_id: text(),
    created_at: integer().notNull(),
    read_at: integer(),
  },
  (t) => [index("notifications_user_idx").on(t.user_id, t.created_at)],
);

/** A friend request (pending) or a friendship (accepted); one row per pair. */
export const friendships = sqliteTable(
  "friendships",
  {
    id: text().primaryKey(),
    requester_id: text().notNull(),
    addressee_id: text().notNull(),
    status: text().$type<"pending" | "accepted">().notNull(),
    created_at: integer().notNull(),
    accepted_at: integer(),
  },
  (t) => [
    uniqueIndex("friendships_pair_idx").on(t.requester_id, t.addressee_id),
    index("friendships_addressee_idx").on(t.addressee_id),
  ],
);

/** Words a person added to their spellchecker. */
export const dictionary_words = sqliteTable(
  "dictionary_words",
  {
    user_id: text().notNull(),
    word: text().notNull(),
    added_at: integer().notNull(),
    /** What the word means, in the person's own words (optional). */
    meaning: text(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.word] })],
);

/**
 * A file kept for a block: an opened PDF or Word document, an image, a research file. The bytes
 * live in object storage (R2) under the id; this row says whose it is and who may read it.
 */
export const files = sqliteTable(
  "files",
  {
    /** Made by the device, so a block can point at the file before it's uploaded. */
    id: text().primaryKey(),
    space_id: text().notNull(),
    /** The block (page or file block) the file belongs to: page shares reach it through this. */
    block_id: text().notNull(),
    owner_id: text().notNull(),
    name: text().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    created_at: integer().notNull(),
  },
  (t) => [index("files_space_idx").on(t.space_id)],
);

/**
 * A reading channel: friends reading one book together. The book is a page in the starter's
 * workspace; members get it as a viewer page share (`shared_page` on their row says the channel
 * made that share, so leaving takes it back). One person's theme is shown to everyone who
 * follows it while reading the book in the channel.
 */
export const reading_channels = sqliteTable(
  "reading_channels",
  {
    id: text().primaryKey(),
    page_id: text().notNull(),
    space_id: text().notNull(),
    owner_id: text().notNull(),
    title: text().notNull(),
    /** Whose theme the channel shows (the owner unless they approved someone's suggestion). */
    theme_from: text().notNull(),
    /** That person's look right now: {scene, weather, time, shuffle}. */
    look: text({ mode: "json" }).$type<Record<string, unknown>>(),
    look_at: integer(),
    created_at: integer().notNull(),
    /** Closed by the owner: kept for the counters, no longer shared. */
    closed_at: integer(),
  },
  (t) => [index("reading_channels_page_idx").on(t.page_id)],
);

/** Someone in a reading channel: invited, reading, or gone. */
export const channel_members = sqliteTable(
  "channel_members",
  {
    channel_id: text().notNull(),
    user_id: text().notNull(),
    status: text().$type<"invited" | "joined" | "left">().notNull(),
    invited_by: text(),
    /** Shows the channel's theme while reading the book (0 = keeps their own). */
    follow: integer({ mode: "boolean" }).notNull(),
    /** Asked for their theme to be the channel's; the owner approves. */
    suggested_at: integer(),
    /** 0..1 through the book, and a label for it ("Page 12 of 240"). */
    progress: real().notNull(),
    position: text(),
    finished_at: integer(),
    read_at: integer(),
    joined_at: integer(),
    created_at: integer().notNull(),
    shared_page: integer({ mode: "boolean" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.channel_id, t.user_id] }), index("channel_members_user_idx").on(t.user_id)],
);

/**
 * Where each record lives, kept from the ops that set these fields (last writer wins by HLC,
 * like the clients). Enough to answer "which workspace" and "which pages is it under".
 */
export const server_records = sqliteTable(
  "server_records",
  {
    id: text().primaryKey(),
    table_name: text().$type<TableName>().notNull(),
    space_id: text(),
    parent_id: text(),
    parent_table: text(),
    type: text(),
    /** {field: hlc} for the fields above. */
    clocks: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
  },
  (t) => [index("server_records_parent_idx").on(t.parent_id)],
);

export type ServerOpRow = typeof server_ops.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type ServerRecordRow = typeof server_records.$inferSelect;

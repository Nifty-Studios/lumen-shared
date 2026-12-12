// Accounts and sharing: the wire format between the apps and lumen-server.
//   POST /auth/signup  SignUpRequest -> AuthResponse      POST /auth/login  LogInRequest -> AuthResponse
//   POST /auth/logout                                     GET  /me -> Me
//   POST /auth/claim-legacy (x-legacy-token header): ownerless workspaces from before accounts -> this user
//   GET/POST/DELETE /spaces/:id/members                   GET/POST/DELETE /pages/:id/shares
//   GET  /sync/live?token=… (WebSocket): LiveMessage
//   Notifications, friends and the personal dictionary are described further down.
// Every other request carries `authorization: Bearer <token>`.

import { z } from "zod";

export const SPACE_ROLES = ["owner", "editor", "viewer"] as const;
export type SpaceRole = (typeof SPACE_ROLES)[number];
export const PAGE_ROLES = ["editor", "viewer"] as const;
export type PageRole = (typeof PAGE_ROLES)[number];
export type Role = SpaceRole;

const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };
/** The stronger of two roles (either may be missing). */
export const strongerRole = (a: Role | undefined, b: Role | undefined): Role | undefined =>
  !a ? b : !b ? a : RANK[a] >= RANK[b] ? a : b;
export const canEdit = (role: Role | undefined) => role === "owner" || role === "editor";

export const MIN_PASSWORD = 8;

const email = z.email().max(254).transform((e) => e.trim().toLowerCase());

export const signUpRequestSchema = z.object({
  email,
  password: z.string().min(MIN_PASSWORD).max(200),
  name: z.string().trim().min(1).max(80),
  device_name: z.string().trim().min(1).max(80),
});
export type SignUpRequest = z.input<typeof signUpRequestSchema>;

export const logInRequestSchema = z.object({
  email,
  password: z.string().min(1).max(200),
  device_name: z.string().trim().min(1).max(80),
});
export type LogInRequest = z.input<typeof logInRequestSchema>;

/** Deleting an account: the password confirms it (in the apps, with the session's token). */
export const deleteAccountRequestSchema = z.object({ password: z.string().min(1).max(200) });
/** The same from the web page, which has no session: the email and the password. */
export const deleteAccountFormSchema = z.object({ email, password: z.string().min(1).max(200) });

export const userSchema = z.object({ id: z.string(), email: z.string(), name: z.string() });
export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({ user: userSchema, token: z.string() });
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const meSchema = z.object({
  user: userSchema,
  /** Workspaces this user is a member of. */
  spaces: z.array(z.object({ id: z.string(), role: z.enum(SPACE_ROLES) })),
  /** Pages shared with this user directly (outside workspaces they belong to). */
  pages: z.array(z.object({ id: z.string(), space_id: z.string(), role: z.enum(PAGE_ROLES) })),
});
export type Me = z.infer<typeof meSchema>;

export const inviteRequestSchema = z.object({
  email,
  role: z.enum(SPACE_ROLES),
  /** The page or workspace name, for the notification the other person gets. */
  title: z.string().trim().max(200).optional(),
});
export type InviteRequest = z.input<typeof inviteRequestSchema>;

export const personSchema = z.object({
  /** Missing while the invite is pending (no account with that email yet). */
  user_id: z.string().optional(),
  email: z.string(),
  name: z.string().optional(),
  role: z.enum(SPACE_ROLES),
  pending: z.boolean(),
});
export type Person = z.infer<typeof personSchema>;
export const peopleSchema = z.object({ people: z.array(personSchema) });

export const removePersonSchema = z.object({ email });

// --- notifications ---
//   GET  /notifications -> NotificationList        POST /notifications/read {ids?} (none = all)

export const NOTIFICATION_KINDS = ["page_shared", "space_shared", "friend_request", "friend_accepted", "channel_invite", "channel_joined", "channel_finished", "channel_suggestion", "channel_theme"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const notificationSchema = z.object({
  id: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  title: z.string(),
  body: z.string(),
  /** Who caused it. */
  actor: z.object({ id: z.string(), name: z.string(), email: z.string() }).optional(),
  /** The page to open (a shared page, or a shared workspace's first page). */
  page_id: z.string().optional(),
  space_id: z.string().optional(),
  /** The friend request it's about. */
  friendship_id: z.string().optional(),
  /** The reading channel it's about. */
  channel_id: z.string().optional(),
  created_at: z.number(),
  read_at: z.number().optional(),
});
export type LumenNotification = z.infer<typeof notificationSchema>;
/**
 * Kinds this app doesn't know yet are dropped instead of failing the whole list. (Apps before 3.0
 * fail on them, so the server sends channel kinds only to apps that ask with `?v=3`.)
 */
export const notificationListSchema = z.object({
  notifications: z.preprocess(
    (list) => (Array.isArray(list) ? list.filter((n) => NOTIFICATION_KINDS.includes((n as { kind?: never })?.kind as never)) : list),
    z.array(notificationSchema),
  ),
});
export const markReadSchema = z.object({ ids: z.array(z.string()).max(500).optional() });

/** A phone's push token, for its session: notices reach it while Lumen is closed. */
export const pushRegistrationSchema = z.object({
  platform: z.enum(["android", "ios"]),
  token: z.string().min(8).max(4096),
  device_id: z.string().min(1).max(200),
});
export type PushRegistration = z.infer<typeof pushRegistrationSchema>;

// --- friends ---
//   GET /friends -> FriendList    POST /friends {email}    POST /friends/:id/accept    DELETE /friends/:id

export const friendSchema = z.object({
  /** The friendship (or request) id. */
  id: z.string(),
  user: userSchema,
  /** accepted; incoming = they asked you; outgoing = you asked them. */
  status: z.enum(["accepted", "incoming", "outgoing"]),
  since: z.number(),
});
export type Friend = z.infer<typeof friendSchema>;
export const friendListSchema = z.object({ friends: z.array(friendSchema) });
export const friendRequestSchema = z.object({ email });

// --- reading channels (friends reading one book together) ---
//   GET  /channels -> ChannelList (yours, with members, plus the counters)
//   POST /channels {page_id, title, friends: user ids} -> Channel (one per book per starter)
//   POST /channels/:id/invite {friends}      POST /channels/:id/join      POST /channels/:id/leave
//   POST /channels/:id/progress {progress, position?, finished?}
//   POST /channels/:id/look {look}            (only whoever the channel's theme comes from)
//   POST /channels/:id/follow {follow}        POST /channels/:id/suggest {on}
//   POST /channels/:id/theme {from: user id}  (the owner: approve a suggestion, or take it back)
//   Live {type: "channels"} when any of your channels changes.

/** A theme as the channel shares it: the same values as the theme settings. */
export const channelLookSchema = z.object({
  scene: z.string().max(40).nullable(),
  weather: z.string().max(20),
  time: z.string().max(20),
  shuffle: z.boolean().optional(),
});
export type ChannelLook = z.infer<typeof channelLookSchema>;

export const channelMemberSchema = z.object({
  user: userSchema,
  status: z.enum(["invited", "joined", "left"]),
  follow: z.boolean(),
  suggested: z.boolean(),
  progress: z.number(),
  position: z.string().nullable(),
  finished_at: z.number().nullable(),
  read_at: z.number().nullable(),
});
export type ChannelMember = z.infer<typeof channelMemberSchema>;

export const channelSchema = z.object({
  id: z.string(),
  page_id: z.string(),
  space_id: z.string(),
  title: z.string(),
  owner_id: z.string(),
  theme_from: z.string(),
  look: channelLookSchema.nullable(),
  created_at: z.number(),
  closed_at: z.number().nullable(),
  members: z.array(channelMemberSchema),
});
export type Channel = z.infer<typeof channelSchema>;

/** The fun counters: books read with friends, and finished with them. */
export const readingStatsSchema = z.object({
  /** Channels you read in with at least one friend who joined. */
  together: z.number(),
  /** Of those, books you and at least one friend both finished. */
  finished: z.number(),
  friends: z.array(z.object({ user: userSchema, together: z.number(), finished: z.number() })),
});
export type ReadingStats = z.infer<typeof readingStatsSchema>;

export const channelListSchema = z.object({ channels: z.array(channelSchema), stats: readingStatsSchema });
export type ChannelList = z.infer<typeof channelListSchema>;

const ids = z.array(z.string().min(1).max(64)).max(50);
export const createChannelSchema = z.object({ page_id: z.string().min(1).max(64), title: z.string().trim().min(1).max(300), friends: ids });
export const channelInviteSchema = z.object({ friends: ids.min(1) });
export const channelProgressSchema = z.object({
  progress: z.number().min(0).max(1),
  position: z.string().max(80).optional(),
  finished: z.boolean().optional(),
});
export const channelFollowSchema = z.object({ follow: z.boolean() });
export const channelSuggestSchema = z.object({ on: z.boolean() });
export const channelThemeSchema = z.object({ from: z.string().min(1).max(64) });
export const channelLookChangeSchema = z.object({ look: channelLookSchema });

// --- personal dictionary (words the spellchecker accepts, each with an optional meaning) ---
//   GET /dictionary -> Dictionary    POST /dictionary {add?, remove?, define?} -> Dictionary

const word = z.string().trim().min(1).max(64);
const meaning = z.string().trim().max(2000);
export const dictionaryEntrySchema = z.object({ word: z.string(), meaning: z.string().optional() });
export type DictionaryEntry = z.infer<typeof dictionaryEntrySchema>;
export const dictionarySchema = z.object({
  words: z.array(z.string()),
  /** The same words with their meanings (missing from servers before meanings existed). */
  entries: z.array(dictionaryEntrySchema).optional(),
});
export const dictionaryChangeSchema = z.object({
  add: z.array(word).max(1000).optional(),
  remove: z.array(word).max(1000).optional(),
  /** Sets meanings (adding the word if needed); an empty meaning clears it. */
  define: z.array(z.object({ word, meaning })).max(1000).optional(),
});

// --- profile ---
//   GET /profile -> Profile    POST /profile {birthday?, modes?} -> Profile (fields left out stay as they are)

/** "MM-DD", or "YYYY-MM-DD" with the year; null = not given. */
const birthday = z
  .string()
  .regex(/^(\d{4}-)?(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  .nullable();
/** What the person uses Lumen for (the first-run question); null = not answered yet. */
/**
 * What Lumen is used for. `documents` (editing Word-style documents) and `reading` (books and
 * files) came in 2.3: left out, Documents follows Notes or Writing and Reading is on (modeOn).
 */
export const modesSchema = z.object({ tasks: z.boolean(), notes: z.boolean(), writing: z.boolean(), documents: z.boolean().optional(), reading: z.boolean().optional() });
export type Modes = z.infer<typeof modesSchema>;
export type Mode = "tasks" | "notes" | "writing" | "documents" | "reading";

/** Whether a section is on, with the defaults for answers from before 2.3. */
export function modeOn(modes: Modes, mode: Mode): boolean {
  if (mode === "documents") return modes.documents ?? (modes.notes || modes.writing);
  if (mode === "reading") return modes.reading ?? true;
  return modes[mode];
}
export const profileSchema = z.object({ birthday, modes: modesSchema.nullable().optional() });
export type Profile = z.infer<typeof profileSchema>;
export const profileChangeSchema = z.object({ birthday: birthday.optional(), modes: modesSchema.nullable().optional() });
export type ProfileChange = z.infer<typeof profileChangeSchema>;

/** Server -> client over the live socket. */
export type LiveMessage = { type: "ops" } | { type: "access" } | { type: "inbox" } | { type: "friends" } | { type: "dictionary" } | { type: "profile" } | { type: "channels" } | { type: "ping" };

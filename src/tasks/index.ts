// Tasks: to-dos with a day, a time, a repeat, reminders, a priority and tags, kept in lists.
// Stored as `task` blocks inside `task_list` blocks (see client/tasks.ts), so they sync,
// merge field by field and follow workspace roles like pages do. Pure functions, no database.
//
// Days are local calendar days ("2026-12-25") and times local wall-clock ("14:30"), like the
// calendar, so a task stays on its day when the device changes timezone.

import { addDays, isHm, isYmd, occursOn, parseYmd, today as todayYmd, ymd, type CalendarEvent, type Repeat } from "../calendar";

export type { Repeat } from "../calendar";

/** 0 none, 1 low, 2 medium, 3 high. */
export type Priority = 0 | 1 | 2 | 3;

export interface Task {
  id: string;
  spaceId: string;
  /** The list it's in (for a subtask: its top task's list). */
  listId: string;
  /** The task it's a step of, or null. */
  parentId: string | null;
  title: string;
  done: boolean;
  /** When it was ticked, epoch ms. */
  doneAt: number | null;
  /** YYYY-MM-DD, or null for "someday". */
  due: string | null;
  /** HH:MM, or null for any time that day. */
  time: string | null;
  repeat: Repeat;
  /** Last day a repeating task comes back (inclusive). */
  until: string | null;
  /** The first day of a repeating task: repeats count from here, not from the moved due day. */
  anchor: string | null;
  /** Minutes before the due time (an all-day task counts from 09:00). */
  reminders: number[];
  priority: Priority;
  notes: string;
  tags: string[];
  /** Ordered step ids. */
  steps: string[];
  createdAt: number;
  editable?: boolean | undefined;
}

export interface TaskList {
  id: string;
  spaceId: string;
  name: string;
  /** Icon name from @lumen/shared/icons and a color token. */
  icon: string;
  color: string | null;
  /** Ordered task ids. */
  taskIds: string[];
  /** The list every workspace has, where quick-added tasks go. */
  inbox: boolean;
  editable?: boolean | undefined;
}

export const PRIORITIES: { value: Priority; label: string; color: string | null }[] = [
  { value: 0, label: "No priority", color: null },
  { value: 1, label: "Low", color: "blue" },
  { value: 2, label: "Medium", color: "orange" },
  { value: 3, label: "High", color: "red" },
];

/** The id of a workspace's Inbox list. Fixed, so two offline devices make the same list. */
export const inboxId = (spaceId: string) => `inbox:${spaceId}`;

export const isPriority = (n: unknown): n is Priority => n === 0 || n === 1 || n === 2 || n === 3;

/** A tag as stored: lowercase, no "#", no spaces. */
export const normalizeTag = (t: string) =>
  t
    .trim()
    .replace(/^#+/, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .slice(0, 40);

// ---- when ---------------------------------------------------------------------------------

export type Bucket = "overdue" | "today" | "tomorrow" | "week" | "later" | "someday" | "done";

export const BUCKET_LABEL: Record<Bucket, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "Next 7 days",
  later: "Later",
  someday: "Someday",
  done: "Done",
};

/** Where a task sits in time, seen from `today`. */
export function bucketOf(t: Pick<Task, "done" | "due">, today = todayYmd()): Bucket {
  if (t.done) return "done";
  if (!t.due) return "someday";
  if (t.due < today) return "overdue";
  if (t.due === today) return "today";
  if (t.due === addDays(today, 1)) return "tomorrow";
  if (t.due <= addDays(today, 7)) return "week";
  return "later";
}

/** The next day a repeating task is due after `after` (exclusive), or null if it has ended. */
export function nextDue(t: Pick<Task, "due" | "repeat" | "until" | "anchor">, after: string): string | null {
  if (t.repeat === "none" || !t.due) return null;
  const rule = { date: t.anchor ?? t.due, repeat: t.repeat, until: t.until };
  for (let d = addDays(after, 1), i = 0; i < 800; d = addDays(d, 1), i++) {
    if (t.until && d > t.until) return null;
    if (occursOn(rule, d)) return d;
  }
  return null;
}

/**
 * What ticking a task changes. A repeating task isn't finished: it moves to its next day
 * (counted from the later of its due day and today, so a late tick doesn't leave it overdue).
 */
export function completion(t: Task, now = Date.now()): { done: boolean; doneAt: number | null; due?: string; anchor?: string } {
  const next = t.due ? nextDue(t, [t.due, todayYmd(now)].sort()[1]!) : null;
  if (next) return { done: false, doneAt: null, due: next, anchor: t.anchor ?? t.due! };
  return { done: true, doneAt: now };
}

/** Sort for a day's list: undone first, timed before untimed, then priority, then the list's order. */
export function compareTasks(a: Task, b: Task, order: Map<string, number> = new Map()) {
  return (
    Number(a.done) - Number(b.done) ||
    (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
    (a.time ? 0 : 1) - (b.time ? 0 : 1) ||
    (a.time ?? "").localeCompare(b.time ?? "") ||
    b.priority - a.priority ||
    (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) ||
    a.createdAt - b.createdAt
  );
}

/** Undone tasks with a due day, as calendar events (for the calendar and for reminders). */
export function taskEvents(tasks: Task[]): CalendarEvent[] {
  return tasks
    .filter((t) => !t.done && t.due)
    .map((t) => ({
      id: `task:${t.id}`,
      spaceId: t.spaceId,
      title: t.title,
      date: t.due!,
      time: t.time,
      endTime: null,
      // Only the current due day shows: the next one appears once this one is ticked.
      repeat: "none" as Repeat,
      until: null,
      reminders: t.reminders,
      sticker: "alarm",
      notes: t.notes,
      celebrate: null,
      editable: t.editable,
    }));
}

/** "Today", "Tomorrow", "Fri", "12 Dec", "12 Dec 2027". */
export function dueLabel(due: string, today = todayYmd()): string {
  if (due === today) return "Today";
  if (due === addDays(today, 1)) return "Tomorrow";
  if (due === addDays(today, -1)) return "Yesterday";
  const d = parseYmd(due);
  if (due > today && due <= addDays(today, 6)) return d.toLocaleDateString(undefined, { weekday: "short" });
  const sameYear = due.slice(0, 4) === today.slice(0, 4);
  return d.toLocaleDateString(undefined, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

// ---- quick add ------------------------------------------------------------------------------

export interface QuickAdd {
  title: string;
  due: string | null;
  time: string | null;
  repeat: Repeat;
  priority: Priority;
  tags: string[];
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const weekdayIndex = (w: string) => WEEKDAYS.findIndex((d) => w.length >= 3 && d.startsWith(w));
const monthIndex = (m: string) => MONTHS.findIndex((d) => m.length >= 3 && d.startsWith(m));

/** The next day `w` (0 = Sunday) falls on: today counts, unless `notToday` ("next fri"). */
function upcomingWeekday(from: string, w: number, notToday: boolean) {
  const diff = (w - parseYmd(from).getDay() + 7) % 7;
  return addDays(from, diff === 0 && notToday ? 7 : diff);
}

function dayOf(y: number, m: number, d: number): string | null {
  const s = `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isYmd(s) && parseYmd(s).getDate() === d ? s : null;
}

/** A day with no year: this year's, or next year's if it has passed. */
function nextYearly(today: string, m: number, d: number) {
  const y = Number(today.slice(0, 4));
  const thisYear = dayOf(y, m, d);
  return thisYear && thisYear >= today ? thisYear : dayOf(y + 1, m, d);
}

function hm(h: number, m: number, ampm?: string) {
  if (ampm) {
    const pm = ampm.toLowerCase().startsWith("p");
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (pm ? 12 : 0);
  }
  const s = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return isHm(s) ? s : null;
}

/**
 * Reads the bits of a quick-added task: "Call mum fri 5pm !2 #home", "Rent every month 1 jan",
 * "Pay invoice tomorrow at 9", "Review draft in 3 days". What isn't understood stays in the title.
 * Day words: today, tonight, tomorrow (tmr, tmrw), weekdays (fri, next fri), next week,
 * in N days/weeks, 25 dec, dec 25, 25/12, 2027-01-05. Priority: !1–!3 or !, !!, !!!.
 */
export function parseQuickAdd(input: string, now = Date.now()): QuickAdd {
  const today = todayYmd(now);
  let text = ` ${input.trim()} `;
  const out: QuickAdd = { title: "", due: null, time: null, repeat: "none", priority: 0, tags: [] };
  const take = (re: RegExp, f: (m: RegExpMatchArray) => boolean | void) => {
    const m = text.match(re);
    if (m && f(m) !== false) text = text.replace(m[0], " ");
  };

  // Tags and priority first: they can sit anywhere.
  for (let m = text.match(/\s#([\p{L}\p{N}_-]+)(?=\s)/u); m; m = text.match(/\s#([\p{L}\p{N}_-]+)(?=\s)/u)) {
    const tag = normalizeTag(m[1]!);
    if (tag && !out.tags.includes(tag)) out.tags.push(tag);
    text = text.replace(m[0], " ");
  }
  take(/\s!([1-3])(?=\s)/, (m) => void (out.priority = Number(m[1]) as Priority));
  take(/\s(!{1,3})(?=\s)/, (m) => void (out.priority = Math.max(out.priority, m[1]!.length) as Priority));

  // Repeats: "every day/week/month/year", "every monday", "daily", "weekly"…
  take(/\s(?:every\s+(day|week|month|year|weekday|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*)|(daily|weekly|monthly|yearly|annually))(?=\s)/i, (m) => {
    const w = (m[1] ?? m[2])!.toLowerCase();
    if (w === "day" || w === "daily") out.repeat = "daily";
    else if (w === "week" || w === "weekly") out.repeat = "weekly";
    else if (w === "month" || w === "monthly") out.repeat = "monthly";
    else if (w === "year" || w === "yearly" || w === "annually") out.repeat = "yearly";
    else if (weekdayIndex(w) >= 0) {
      out.repeat = "weekly";
      out.due = upcomingWeekday(today, weekdayIndex(w), false);
    } else return false;
  });

  // Times: "at 5", "5pm", "5:30 pm", "17:00", "noon", "tonight" (also a day).
  take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)/i, (m) => {
    const t = hm(Number(m[1]), Number(m[2] ?? 0), m[3]);
    if (!t) return false;
    out.time = t;
  });
  if (!out.time)
    take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, (m) => {
      out.time = hm(Number(m[1]), Number(m[2]));
    });
  if (!out.time)
    take(/\sat\s+(\d{1,2})(?=\s)/i, (m) => {
      const h = Number(m[1]);
      // "at 5" means the afternoon; "at 9" the morning.
      const t = hm(h >= 1 && h <= 7 ? h + 12 : h, 0);
      if (!t) return false;
      out.time = t;
    });
  take(/\s(noon|midday)(?=\s)/i, () => void (out.time = "12:00"));
  take(/\s(tonight)(?=\s)/i, () => {
    out.due ??= today;
    out.time ??= "20:00";
  });

  // Days.
  take(/\s(today|tod)(?=\s)/i, () => void (out.due = today));
  take(/\s(tomorrow|tmrw?|tmw)(?=\s)/i, () => void (out.due = addDays(today, 1)));
  take(/\snext\s+week(?=\s)/i, () => void (out.due = upcomingWeekday(today, 1, true)));
  take(/\sin\s+(\d{1,3}|a|an|one|two|three)\s+(day|week|month)s?(?=\s)/i, (m) => {
    const words: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const n = words[m[1]!.toLowerCase()] ?? Number(m[1]);
    const unit = m[2]!.toLowerCase();
    if (unit === "month") {
      const d = parseYmd(today);
      d.setMonth(d.getMonth() + n);
      out.due = ymd(d);
    } else out.due = addDays(today, unit === "week" ? n * 7 : n);
  });
  take(/\s(next\s+)?(?:on\s+)?(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*(?=\s)/i, (m) => {
    const w = weekdayIndex(m[2]!.toLowerCase());
    if (w < 0) return false;
    out.due = upcomingWeekday(today, w, !!m[1]);
  });
  take(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/, (m) => {
    const d = dayOf(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!d) return false;
    out.due = d;
  });
  take(/\s(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})(?:\s+(\d{4}))?(?=\s)/i, (m) => {
    const mo = monthIndex(m[2]!.toLowerCase());
    if (mo < 0) return false;
    const d = m[3] ? dayOf(Number(m[3]), mo, Number(m[1])) : nextYearly(today, mo, Number(m[1]));
    if (!d) return false;
    out.due = d;
  });
  take(/\s(?:on\s+)?([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?=\s)/i, (m) => {
    const mo = monthIndex(m[1]!.toLowerCase());
    if (mo < 0) return false;
    const d = m[3] ? dayOf(Number(m[3]), mo, Number(m[2])) : nextYearly(today, mo, Number(m[2]));
    if (!d) return false;
    out.due = d;
  });
  // 25/12 (day first, as most of the world writes it; 12/25 is read as month first when the day can't be a month).
  take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => {
    let day = Number(m[1]);
    let mon = Number(m[2]);
    if (mon > 12 && day <= 12) [day, mon] = [mon, day];
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined;
    const d = year ? dayOf(year, mon - 1, day) : nextYearly(today, mon - 1, day);
    if (!d) return false;
    out.due = d;
  });

  // A time with no day: today if it's still ahead, else tomorrow.
  if (out.time && !out.due) {
    const nowHm = new Date(now).toTimeString().slice(0, 5);
    out.due = out.time > nowHm ? today : addDays(today, 1);
  }
  // A repeat with no day starts today.
  if (out.repeat !== "none" && !out.due) out.due = today;

  out.title = text.replace(/\s+/g, " ").trim();
  return out;
}

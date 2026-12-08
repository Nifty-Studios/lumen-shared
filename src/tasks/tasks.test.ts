import { describe, expect, it } from "vitest";
import { at } from "../calendar";
import { bucketOf, completion, nextDue, parseQuickAdd, taskEvents, type Task } from "./index";

// Wednesday 2 December 2026, 10:00 local.
const NOW = at("2026-12-02", "10:00");

const task = (over: Partial<Task>): Task => ({
  id: "t",
  spaceId: "s",
  listId: "l",
  parentId: null,
  title: "Task",
  done: false,
  doneAt: null,
  due: null,
  time: null,
  repeat: "none",
  until: null,
  anchor: null,
  reminders: [],
  priority: 0,
  notes: "",
  tags: [],
  steps: [],
  createdAt: 0,
  ...over,
});

describe("quick add", () => {
  const q = (s: string) => parseQuickAdd(s, NOW);

  it("leaves plain text alone", () => {
    expect(q("Buy milk")).toEqual({ title: "Buy milk", due: null, time: null, repeat: "none", priority: 0, tags: [] });
  });

  it("reads days", () => {
    expect(q("Buy milk today").due).toBe("2026-12-02");
    expect(q("Buy milk tomorrow").due).toBe("2026-12-03");
    expect(q("Buy milk tmrw").due).toBe("2026-12-03");
    expect(q("Call mum fri").due).toBe("2026-12-04");
    expect(q("Call mum wednesday").due).toBe("2026-12-02");
    expect(q("Call mum next wed").due).toBe("2026-12-09");
    expect(q("Plan next week").due).toBe("2026-12-07");
    expect(q("Review in 3 days").due).toBe("2026-12-05");
    expect(q("Review in 2 weeks").due).toBe("2026-12-16");
    expect(q("Party 25 dec").due).toBe("2026-12-25");
    expect(q("Party dec 25th").due).toBe("2026-12-25");
    expect(q("Dentist 5 jan").due).toBe("2027-01-05");
    expect(q("Dentist 2027-03-04").due).toBe("2027-03-04");
    expect(q("Dentist 25/12").due).toBe("2026-12-25");
    expect(q("Dentist 12/25").due).toBe("2026-12-25");
    expect(q("Dentist 31 feb").title).toBe("Dentist 31 feb");
  });

  it("reads times and puts an undated time on the next such moment", () => {
    expect(q("Call mum fri 5pm")).toMatchObject({ title: "Call mum", due: "2026-12-04", time: "17:00" });
    expect(q("Call at 5:30 pm")).toMatchObject({ title: "Call", due: "2026-12-02", time: "17:30" });
    expect(q("Standup 09:15")).toMatchObject({ title: "Standup", due: "2026-12-03", time: "09:15" });
    expect(q("Pay invoice tomorrow at 9")).toMatchObject({ title: "Pay invoice", due: "2026-12-03", time: "09:00" });
    expect(q("Pay invoice at 5")).toMatchObject({ due: "2026-12-02", time: "17:00" });
    expect(q("Lunch noon")).toMatchObject({ title: "Lunch", time: "12:00" });
    expect(q("Read tonight")).toMatchObject({ title: "Read", due: "2026-12-02", time: "20:00" });
  });

  it("reads priority, tags and repeats", () => {
    expect(q("Call mum fri 5pm !2 #home #Family")).toMatchObject({ title: "Call mum", priority: 2, tags: ["home", "family"] });
    expect(q("Urgent thing !!!").priority).toBe(3);
    expect(q("Water plants every week")).toMatchObject({ title: "Water plants", repeat: "weekly", due: "2026-12-02" });
    expect(q("Gym every monday")).toMatchObject({ title: "Gym", repeat: "weekly", due: "2026-12-07" });
    expect(q("Rent monthly 1 jan")).toMatchObject({ title: "Rent", repeat: "monthly", due: "2027-01-01" });
    expect(q("Email #1 about the room").title).toBe("Email about the room");
  });

  it("takes a lone weekday as a day, but a month name only with a day number", () => {
    expect(q("Read Monday Morning Murders").title).toBe("Read Morning Murders");
    expect(q("Fix the march parade").title).toBe("Fix the march parade");
  });

  it("reads from a Thursday and rolls a date that has passed to next year", () => {
    // Thursday 3 December 2026, 10:00 local.
    const thursday = at("2026-12-03", "10:00");
    const qth = (s: string) => parseQuickAdd(s, thursday);
    expect(qth("call mum fri 5pm")).toMatchObject({ title: "call mum", due: "2026-12-04", time: "17:00" });
    // 1 January has already gone this year, so it means next year's.
    expect(qth("Renew passport 1 jan")).toMatchObject({ title: "Renew passport", due: "2027-01-01" });
    expect(qth("Buy stamps")).toEqual({ title: "Buy stamps", due: null, time: null, repeat: "none", priority: 0, tags: [] });
  });
});

describe("buckets", () => {
  it("places tasks in time", () => {
    const today = "2026-12-02";
    expect(bucketOf(task({ due: "2026-12-01" }), today)).toBe("overdue");
    expect(bucketOf(task({ due: today }), today)).toBe("today");
    expect(bucketOf(task({ due: "2026-12-03" }), today)).toBe("tomorrow");
    expect(bucketOf(task({ due: "2026-12-09" }), today)).toBe("week");
    expect(bucketOf(task({ due: "2026-12-10" }), today)).toBe("later");
    expect(bucketOf(task({}), today)).toBe("someday");
    expect(bucketOf(task({ done: true, due: "2026-12-01" }), today)).toBe("done");
  });
});

describe("repeats", () => {
  it("moves a repeating task on instead of finishing it", () => {
    const weekly = task({ due: "2026-12-02", repeat: "weekly" });
    expect(completion(weekly, NOW)).toEqual({ done: false, doneAt: null, due: "2026-12-09", anchor: "2026-12-02" });
    expect(completion(task({ due: "2026-12-02" }), NOW)).toEqual({ done: true, doneAt: NOW });
  });

  it("doesn't leave a late tick overdue", () => {
    const daily = task({ due: "2026-11-20", repeat: "daily" });
    expect(completion(daily, NOW).due).toBe("2026-12-03");
  });

  it("keeps the 31st through short months by counting from the first day", () => {
    const rent = task({ due: "2027-01-31", repeat: "monthly" });
    expect(nextDue(rent, "2027-01-31")).toBe("2027-03-31");
    expect(nextDue({ ...rent, due: "2027-03-31", anchor: "2027-01-31" }, "2027-03-31")).toBe("2027-05-31");
  });

  it("finishes after its last day", () => {
    const t = task({ due: "2026-12-02", repeat: "daily", until: "2026-12-02" });
    expect(completion(t, NOW)).toEqual({ done: true, doneAt: NOW });
  });
});

describe("calendar", () => {
  it("shows undone tasks with a day", () => {
    const events = taskEvents([task({ id: "a", due: "2026-12-02", reminders: [10], time: "09:00" }), task({ id: "b" }), task({ id: "c", done: true, due: "2026-12-02" })]);
    expect(events.map((e) => e.id)).toEqual(["task:a"]);
    expect(events[0]).toMatchObject({ date: "2026-12-02", time: "09:00", reminders: [10] });
  });
});

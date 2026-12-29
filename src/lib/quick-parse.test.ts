import { describe, expect, it } from "vitest";
import { ideaInputSchema } from "./mind-shared";
import { noteInputSchema } from "./notes";
import { dayAhead, readQuick, type Meaning, type QuickContext } from "./quick-parse";
import { transactionInputSchema } from "./finance/shared";
import { workoutNoteSchema } from "./fitness/shared";
import { pointsInputSchema } from "./metrics-shared";
import { taskInputSchema } from "./tasks/shared";

const TODAY = "2026-12-29"; // a Tuesday
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, ID = uuid(99);
const habit = (n: number, name: string, targetValue = 1, unit: string | null = null, value = 0) => ({ id: uuid(n), name, targetValue, unit, value });
const ctx: QuickContext = {
  today: TODAY, currency: "INR",
  accounts: [{ id: uuid(1), name: "HDFC Savings", type: "savings" }, { id: uuid(2), name: "HDFC Regalia", type: "credit_card" }, { id: uuid(3), name: "Wallet", type: "cash" }],
  choices: { investments: [{ id: uuid(4), name: "Nifty index" }], budgets: [{ id: uuid(5), name: "Food" }, { id: uuid(6), name: "Groceries" }] },
  habits: [habit(10, "Meditate", 10, "minutes"), habit(11, "Read 10 pages", 10, "pages", 4), habit(12, "Gym"), habit(13, "Walk 10,000 steps", 10_000, "steps"), habit(14, "LeetCode problem", 1, "problems"), habit(15, "No phone before 9am")],
  measures: [{ id: uuid(20), name: "Body weight", unit: "kg", value: 80 }, { id: uuid(21), name: "Sleep", unit: "hours", value: null }, { id: uuid(22), name: "LeetCode rating", unit: null, value: null }, { id: uuid(23), name: "LeetCode problems solved", unit: "problems", value: null }],
};
const read = (text: string, more: Partial<QuickContext> = {}) => readQuick(text, { ...ctx, ...more }, ID);
const top = (text: string, more?: Partial<QuickContext>) => read(text, more)[0];
const says = (text: string) => top(text).says;
const kinds = (text: string) => read(text).map((m) => m.kind);
const body = (m: Meaning) => m.save.body as Record<string, unknown>;

describe("what a line in the plus means", () => {
  it("reads money, says all of it, and offers the other direction", () => {
    expect(says("groceries 975 card")).toBe("Spend ₹975 on Groceries, from Card");
    expect(says("salary 50000")).toBe("Receive ₹50,000: Salary, into Bank");
    expect(says("groceries 975 from salary")).toBe("Spend ₹975 on Groceries, from Salary");
    expect(says("food at the station 220 yesterday #trip")).toBe("Spend ₹220 on Food at the station, from Salary, counts towards Food, yesterday #trip");
    expect(says("975")).toBe("Spend ₹975, from Salary");
    expect(says("got 500 from ravi")).toBe("Receive ₹500: From ravi, into Bank");
    expect(says("paid cook salary 4000 cash")).toMatch(/^Spend ₹4,000 on Cook salary, from Cash/);
    expect(says("car 1,25,000")).toBe("Spend ₹1,25,000 on Car, from Salary");
    expect(body(top("laptop 1.5 lakh")).amountMinor).toBe(15_000_000);
    expect(kinds("groceries 975")).toEqual(["spent", "task", "note", "idea", "received"]);
    expect(body(top("groceries 975"))).toMatchObject({ id: ID, kind: "expense", payee: "Groceries", categoryId: uuid(6), amountMinor: 97_500, accountId: uuid(1), date: TODAY });
  });
  it("starts an account you name but don't have", () => {
    expect(top("chai 20", { accounts: [] })).toMatchObject({ start: "cash", says: "Spend ₹20 on Chai, from Cash (new)" });
    expect(top("shoes 4000 card", { accounts: ctx.accounts.slice(0, 1) }).start).toBe("card");
  });
  it("puts money into investments only when you say so", () => {
    expect(says("invested 5000 in nifty index")).toBe("Invest ₹5,000 in Nifty index, from Bank");
    expect(says("sip 2000 gold fund")).toBe("Invest ₹2,000 in gold fund (new), from Bank");
    expect(kinds("groceries 5000")).not.toContain("invested");
  });
  it("does not take other numbers for money", () => {
    for (const text of ["call 9876543210", "meet ravi at 5", "class 10 exam", "room 302", "otp 482913", "bench 3x8 60kg", "2 kg rice", "sleep 7h", "12 december party", "lunch at 1:30", "ran 5 km", "", "read 10 pages", "dinner with 3 friends", "9am standup"]) {
      expect([text, kinds(text).includes("spent") && read(text)[0]?.kind === "spent"]).toEqual([text, false]);
    }
    for (const text of ["call 9876543210", "room 302", "meet ravi at 5", "otp 482913", "bench 3x8 60kg", "2 kg rice"]) expect([text, kinds(text).includes("spent")]).toEqual([text, false]);
    expect(top("plans for 2027").kind).not.toBe("spent");
    expect(top("ran 5k").kind).toBe("workout");
    expect(top("running shoes 4000").kind).toBe("spent");
  });
  it("reads a workout as it was written, however many lines", () => {
    expect(says("bench 3x8 60kg")).toBe("Log a workout: Bench 3x8 60kg");
    expect(body(top("bench 3x8 60kg yesterday"))).toMatchObject({ date: "2026-12-28", notes: "bench 3x8 60kg" });
    expect(body(top("Bench 3x8 60kg\nSquat 5x5 100kg")).notes).toBe("Bench 3x8 60kg\nSquat 5x5 100kg");
    expect(top("20 pushups").kind).toBe("workout");
    expect(top("bench 3x8 60kg tomorrow").kind).toBe("task");
  });
  it("finds your measures, with their units, and puts the old reading back", () => {
    expect(top("weight 79.4")).toMatchObject({ says: "Body weight: 79.4 kg today, instead of 80 kg", undo: { method: "POST", body: { points: [{ date: TODAY, value: 80 }] } } });
    expect(says("body weight 79,4 kg")).toBe("Body weight: 79.4 kg today, instead of 80 kg");
    expect(says("slept 6.5 hrs")).toBe("Sleep: 6.5 hours today");
    expect(top("sleep 7h")).toMatchObject({ kind: "measure", undo: { method: "DELETE", body: { date: TODAY } } });
    expect(top("weight 79.4 yesterday")).toMatchObject({ says: "Body weight: 79.4 kg yesterday", undo: null });
    expect(says("weight 79.4 this morning")).toMatch(/^Body weight: 79.4 kg today/);
    expect(kinds("weight 174 lb")).not.toContain("measure"); // pounds are not kilograms
    expect(kinds("weight 120/80")).not.toContain("measure");
    expect(top("weight").kind).not.toBe("measure");
  });
  it("finds your habits by the word you'd use", () => {
    expect(top("read 6")).toMatchObject({ says: "Read 10 pages: 6 of 10 pages today", save: { body: { value: 6 } }, undo: { body: { value: 4 } } });
    expect(read("read 6")[1]).toMatchObject({ chip: "Read 10 pages, 6 more", says: "Read 10 pages: 6 more, so 10 of 10 pages today", save: { body: { value: 10 } } });
    for (const text of ["meditate", "Meditated", "did meditation", "meditating today"]) expect(says(text)).toBe("Meditate: all 10 minutes today");
    expect(says("walked 8k steps")).toBe("Walk 10,000 steps: 8,000 of 10,000 steps today");
    expect(says("gym")).toBe("Tick off Gym today");
    expect(says("no phone before 9am")).toBe("Tick off No phone before 9am today");
    expect(top("gym 1500").kind).toBe("spent"); // the fee; the tick is a chip
    expect(kinds("gym 1500")).toContain("habit");
    expect(top("read that article about Tokyo").kind).not.toBe("habit");
    expect(top("phone").kind).not.toBe("habit");
    expect(top("meditate tomorrow").kind).toBe("task");
  });
  it("shows every one of yours that shares the name", () => {
    const names = read("leetcode 3").slice(0, 3).map((m) => m.chip);
    expect(read("leetcode 3").map((m) => m.says)).toContain("LeetCode problems solved: 3 today");
    expect(names.sort()).toEqual(["LeetCode problem", "LeetCode problems solved", "LeetCode rating"]);
  });
  it("gives a task its day", () => {
    expect(top("call the dentist tomorrow")).toMatchObject({ kind: "task", says: "Add a task for tomorrow: Call the dentist", save: { body: { title: "Call the dentist", scheduledFor: "2026-12-30" } } });
    expect(read("pay rent 20000 on friday").slice(0, 2).map((m) => m.says)).toEqual(["Add a task for Fri 1 Jan 2027: Pay rent 20000", "Spend ₹20,000 on Rent, from Salary, on Fri 25 Dec"]);
    expect(top("lunch 250 on friday").kind).toBe("spent");
    expect(says("submit the form by friday")).toBe("Add a task for Fri 1 Jan 2027: Submit the form");
    expect(says("Buy a lamp")).toBe("Add a task for today: Buy a lamp");
    expect(says("todo: water the plants")).toBe("Add a task for today: Water the plants");
    const day = (text: string) => dayAhead(text, TODAY)?.date;
    expect([day("in 3 days"), day("next week"), day("day after tomorrow"), day("next friday"), day("on 5 january"), day("jan 5"), day("meet on tue"), day("in a month")])
      .toEqual(["2027-01-01", "2027-01-05", "2026-12-31", "2027-01-08", "2027-01-05", "2027-01-05", "2027-01-05", "2027-01-29"]);
    for (const text of ["we sat outside", "12 december", "marching on", "31 february"]) expect([text, dayAhead(text, TODAY)]).toEqual([text, null]);
  });
  it("keeps everything else as a task, a note or an idea", () => {
    expect(kinds("milk")).toEqual(["task", "note", "idea"]);
    expect(top("the light in the hall was lovely this evening").kind).toBe("note");
    expect(says("idea: an app for plants")).toBe("Keep an idea: An app for plants");
    expect(says("note to self: breathe 975")).toBe("Keep a note: Breathe 975");
  });
  it("copes with nothing, with a lot, and with odd signs", () => {
    expect(read("")).toEqual([]);
    expect(read("  \n ")).toEqual([]);
    const long = `${"a long thought about 975 things ".repeat(400)}`, found = read(long);
    expect(found.map((m) => m.kind)).toEqual(["note", "idea", "task"]);
    for (const text of [long, "a\nb 975", "[[x]] (((", "₹", "0", "-5", "9".repeat(180), "😀 20", "किराना 975"]) for (const m of read(text)) expect(m.says.length).toBeLessThan(400);
    expect(says("किराना 975")).toBe("Spend ₹975 on किराना, from Salary");
  });
  it("only ever sends what the server accepts", () => {
    const schemas = { spent: transactionInputSchema, received: transactionInputSchema, workout: workoutNoteSchema, measure: pointsInputSchema, task: taskInputSchema, note: noteInputSchema, idea: ideaInputSchema } as Record<string, { safeParse: (v: unknown) => { success: boolean } }>;
    for (const text of ["groceries 975 card #home", "salary 50000", "bench 3x8 60kg", "weight 79.4", "call mum tomorrow", "x".repeat(3999), `${"y ".repeat(150)}\nmore`, "975"]) {
      for (const m of read(text)) if (schemas[m.kind]) expect([text.slice(0, 20), m.key, schemas[m.kind].safeParse(m.save.body).success]).toEqual([text.slice(0, 20), m.key, true]);
    }
  });
});

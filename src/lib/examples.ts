import type { HabitFormValues } from "@/lib/habits-shared";
import type { ChallengeInput } from "@/lib/challenges-shared";

/** Ready-filled starting points for the habit and challenge forms, opened with `?example=`. */

export const HABIT_EXAMPLES: Record<
  string,
  { label: string; values: Partial<HabitFormValues> }
> = {
  steps: {
    label: "Walk 10,000 steps",
    values: { name: "Walk 10,000 steps", unit: "steps", targetValue: 10000, schedule: { kind: "daily" } },
  },
  leetcode: {
    label: "Solve a LeetCode problem",
    values: { name: "Solve a LeetCode problem", unit: "problems", targetValue: 1, schedule: { kind: "daily" } },
  },
  read: {
    label: "Read 10 pages",
    values: { name: "Read 10 pages", unit: "pages", targetValue: 10, schedule: { kind: "daily" } },
  },
  water: {
    label: "Drink 8 glasses of water",
    values: { name: "Drink 8 glasses of water", unit: "glasses", targetValue: 8, schedule: { kind: "daily" } },
  },
  language: {
    label: "Practise Japanese",
    values: { name: "Practise Japanese", unit: "minutes", targetValue: 20, schedule: { kind: "daily" } },
  },
  guitar: {
    label: "Practise guitar",
    values: {
      name: "Practise guitar",
      unit: "minutes",
      targetValue: 30,
      schedule: { kind: "times_per_week", timesPerWeek: 3 },
    },
  },
  gym: {
    label: "Go to the gym",
    values: { name: "Go to the gym", schedule: { kind: "times_per_week", timesPerWeek: 4 } },
  },
  smoking: {
    label: "Stop smoking",
    values: { name: "Stop smoking", kind: "break", breakMode: "quit" },
  },
};

export const CHALLENGE_EXAMPLES: Record<
  string,
  {
    label: string;
    name: string;
    description: string;
    durationDays: number;
    strictMode: boolean;
    rules: ChallengeInput["rules"];
  }
> = {
  dunk: {
    label: "30 days towards a dunk",
    name: "30 days towards a dunk",
    description: "Jump training you can't put a number on. Write down what you did and how it felt.",
    durationDays: 30,
    strictMode: false,
    rules: [{ label: "What I worked on", kind: "note", targetValue: null, unit: null }],
  },
  "75-hard": {
    label: "75 days, strict",
    name: "75 days, strict",
    description: "A strict 75 day challenge. One missed day starts it again.",
    durationDays: 75,
    strictMode: true,
    rules: [
      { label: "Two 45-minute workouts, one outdoors", kind: "bool", targetValue: null, unit: null },
      { label: "Follow a diet with no alcohol or cheat meals", kind: "bool", targetValue: null, unit: null },
      { label: "Drink 3.8 litres of water", kind: "count", targetValue: 3.8, unit: "L" },
      { label: "Read 10 pages of non-fiction", kind: "count", targetValue: 10, unit: "pages" },
      { label: "Take a progress photo", kind: "bool", targetValue: null, unit: null },
    ],
  },
  "75-soft": {
    label: "75 days, flexible",
    name: "75 days, flexible",
    description: "A flexible 75 day challenge. Miss a day and keep going.",
    durationDays: 75,
    strictMode: false,
    rules: [
      { label: "One 45-minute workout", kind: "bool", targetValue: null, unit: null },
      { label: "Eat well, drink only on social occasions", kind: "bool", targetValue: null, unit: null },
      { label: "Drink 3 litres of water", kind: "count", targetValue: 3, unit: "L" },
      { label: "Read 10 pages", kind: "count", targetValue: 10, unit: "pages" },
    ],
  },
  "leetcode-30": {
    label: "30 days of LeetCode",
    name: "30 days of LeetCode",
    description: "One problem a day, and a note on the trick you learned.",
    durationDays: 30,
    strictMode: false,
    rules: [
      { label: "Solve one problem", kind: "bool", targetValue: null, unit: null },
      { label: "Write down the trick you learned", kind: "bool", targetValue: null, unit: null },
    ],
  },
  "no-sugar-30": {
    label: "30 days with no sugar",
    name: "30 days with no sugar",
    description: "No added sugar for 30 days. One slip restarts the count.",
    durationDays: 30,
    strictMode: true,
    rules: [{ label: "No added sugar today", kind: "bool", targetValue: null, unit: null }],
  },
  "steps-30": {
    label: "30 days of 10,000 steps",
    name: "30 days of 10,000 steps",
    description: "Walk 10,000 steps a day. Some days will fall short, and that is fine.",
    durationDays: 30,
    strictMode: false,
    rules: [{ label: "Walk 10,000 steps", kind: "count", targetValue: 10000, unit: "steps" }],
  },
};

/** The example for a `?example=` value, or undefined when the key is unknown. */
export function habitExample(key: string | undefined) {
  return key && Object.hasOwn(HABIT_EXAMPLES, key) ? HABIT_EXAMPLES[key] : undefined;
}

export function challengeExample(key: string | undefined) {
  return key && Object.hasOwn(CHALLENGE_EXAMPLES, key) ? CHALLENGE_EXAMPLES[key] : undefined;
}

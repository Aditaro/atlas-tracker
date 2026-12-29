import { z } from "zod";

type Part = { name: string; about: string; /** Not on Home until someone adds it. */ extra?: true };

/** Everything Home can show, in the order it starts with. The greeting and anything Atlas has to tell you always stay. */
export const HOME_PARTS = {
  opponent: { name: "Today's opponent", about: "Loses health as you finish things. Bosses from your story show up here" },
  habits: { name: "Habits", about: "Today's, to tick or fill in" },
  challenges: { name: "Challenges", about: "Today's rules for each one you're doing" },
  tasks: { name: "Tasks", about: "Due today, and anything late" },
  schedule: { name: "Today's events", about: "On days that have any" },
  focus: { name: "Focus timer", about: "While one is running" },
  log: { name: "Quick buttons", about: "One tap to a new entry" },
  money: { name: "Money", about: "What's left this month, and what's due" },
  projects: { name: "Projects", about: "What you're working on, and the next step" },
  goals: { name: "Goals", about: "How far along each one is" },
  glance: { name: "At a glance", about: "A line for each part of Atlas you use" },
  timeline: { name: "Last 30 days", about: "The days you logged something" },
  food: { name: "Food goals", about: "What's left of today's calories and protein", extra: true },
  body: { name: "Muscles this week", about: "The body map, filled in as you train", extra: true },
  measures: { name: "Measures", about: "Weight, sleep and the rest, with today's box", extra: true },
  coming: { name: "Coming up", about: "The next events and birthdays", extra: true },
  watching: { name: "Watching and reading", about: "What you're in the middle of, with +1", extra: true },
} satisfies Record<string, Part>;
export type HomePart = keyof typeof HOME_PARTS;

const KEYS = Object.keys(HOME_PARTS) as HomePart[];
const isPart = (key: string): key is HomePart => Object.hasOwn(HOME_PARTS, key);
const starts = (key: HomePart) => !(HOME_PARTS[key] as Part).extra;

/** What is saved: the parts in your order, with a minus on the ones you took off. */
export const homeSchema = z.object({ parts: z.array(z.string().refine((s) => isPart(s.replace(/^-/, "")))).max(KEYS.length) });

/** Anything the saved list doesn't mention does what it does by default, so a part added in an update still turns up. */
export function homeParts(saved: readonly string[]): { on: HomePart[]; off: HomePart[] } {
  const on = saved.filter(isPart), said = new Set(saved.map((s) => s.replace(/^-/, "")));
  const all = [...new Set([...on, ...KEYS.filter((k) => !said.has(k) && starts(k))])];
  return { on: all, off: KEYS.filter((k) => !all.includes(k)) };
}

export const homeSaved = (on: readonly HomePart[]) => [...on, ...KEYS.filter((k) => !on.includes(k)).map((k) => `-${k}`)];

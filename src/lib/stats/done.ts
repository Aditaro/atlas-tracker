/** Each kind of thing you can have done in a day, for one and for more. Browser-portable. */
const WORDS = {
  habit: ["habit", "habits"], task: ["task", "tasks"], workout: ["workout", "workouts"], focus: ["focus session", "focus sessions"], food: ["food logged", "food logged"],
  note: ["note", "notes"], sit: ["meditation", "meditations"], problem: ["practice problem", "practice problems"], hobby: ["hobby session", "hobby sessions"],
} as const;
export type DoneKind = keyof typeof WORDS;
export type DoneDay = { date: string; n: number; what: string };

/** Every day asked for, with how much was done and what it was, in words. */
export function doneDays(dates: readonly string[], rows: readonly { date: string; kind: DoneKind; n: number }[]): DoneDay[] {
  return dates.map((date) => {
    const mine = rows.filter((r) => r.date === date), order = Object.keys(WORDS);
    mine.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    return { date, n: mine.reduce((sum, r) => sum + r.n, 0), what: mine.map((r) => (r.kind === "food" ? WORDS.food[0] : `${r.n} ${WORDS[r.kind][r.n === 1 ? 0 : 1]}`)).join(", ") || "Nothing done" };
  });
}

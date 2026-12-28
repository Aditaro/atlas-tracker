/**
 * A routine is text, "Bench press 3x8 60kg" on each line, because that is what the workout log fills in.
 * Sets that differ go on the same line: "Bench press 2x8 60kg, 1x6 65kg".
 * The editor reads each line into its parts and writes the same text back. A line that isn't shaped like
 * that ("Warm up first") is kept word for word.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
export type SetGroup = { sets: number; reps: number | null; /** The second number is seconds held, not reps. */ timed: boolean; /** Always kilograms, even when `lb` says it was typed in pounds. */ kg: number | null; lb?: true };
/** The first run of equal sets sits on the line itself and the rest in `more`, so a draft saved before sets could differ still opens. */
export type RoutineLine = Omit<SetGroup, "sets"> & { name: string; sets: number | null; more?: SetGroup[]; /** What was written after the sets: "slow", ", left side first". */ comment?: string };
export type OneSet = Omit<SetGroup, "sets">;

export const NEW_LINE: RoutineLine = { name: "", sets: 3, reps: 8, timed: false, kg: null };

const LB = 0.45359237;
const tidy = (n: number) => Number(n.toFixed(3));
/** The weight as you typed it, in the unit you typed it in. */
export const weightShown = (s: Pick<OneSet, "kg" | "lb">) => (s.kg === null ? null : tidy(s.lb ? s.kg / LB : s.kg));
export const weightTyped = (n: number | null, lb?: true) => (n === null ? null : lb ? n * LB : n);

/* ---------------------------------------------------------------- reading */

const TIME = String.raw`s(?:ec(?:ond)?s?)?|min(?:ute)?s?`, NUMBER = String.raw`\d{1,4}(?:\.\d{1,3})?`, UNIT = "kgs?|lbs?";
const REPS = String.raw`(?<reps>${NUMBER})(?:\s*(?<time>${TIME})\b)?(?:\s*reps?\b)?`;
const weightAfter = (joins: string) => String.raw`(?:(?<at>${joins})(?<weight>${NUMBER})\s*(?<unit>${UNIT})?)?`;
const shape = (text: string) => new RegExp(`^${text}$`, "i");
const AT = String.raw`\s*@\s*|\s+at\s+|\s+`, SETS = String.raw`(?<sets>\d{1,2})\s*`;
/** 3x8 60kg, 3x8@60, 3x8x60kg · 4 sets 50kg · 60kg x 8 · 8@60, or just the 8 in "8,8,6 60kg" */
const SHAPES = [shape(String.raw`${SETS}[x×]\s*${REPS}${weightAfter(String.raw`${AT}|\s*[x×]\s*`)}`), shape(`${SETS}sets?${weightAfter(AT)}`),
  shape(String.raw`(?<weight>${NUMBER})\s*(?<unit>${UNIT})\s*[x×]\s*${REPS}`), shape(REPS + weightAfter(AT))];
/** All up to the last number and its unit. What follows has no numbers in it, so it is a comment. */
const HEAD = new RegExp(String.raw`^(.*\d(?:\s*(?:${UNIT}|sets?|reps?|${TIME})\b){0,2})(.*)$`, "i");
/** After the sets: nothing, or words set apart from them that can't be taken for a unit. */
const COMMENT = new RegExp(String.raw`^(?:$|(?=[\s,;:.!(])(?![\s,;:.!(]*(?:${UNIT}|sets?|reps?|${TIME}|[x×@%])(?!\p{L})))`, "iu");
const NOTATION = /\d\s*(?:[x×@]\s*\d|(?:kgs?|lbs?|sets?)\b)/i;

function readSets(text: string): { groups: SetGroup[]; comment?: string } | null {
  const [, head, tail] = HEAD.exec(text) ?? [];
  if (!head || !COMMENT.test(tail)) return null;
  if (/^\d+,\d+$/.test(text.trim())) return null; // "82,5" and "12,500" are one number as often as two sets
  const inPounds = /lb/i.test(head) && !/kg/i.test(head);
  const items = head.split(/[,;]/).map((s) => s.trim()), groups: SetGroup[] = [];
  let bare: SetGroup[] = [], held: SetGroup | null = null;

  for (const item of items) {
    const m = SHAPES.map((s) => s.exec(item)?.groups).find(Boolean);
    if (!m) return null;
    const reps = m.reps === undefined ? null : Number(m.reps) * (/^m/i.test(m.time ?? "") ? 60 : 1), sets = Number(m.sets ?? 1);
    if (sets < 1 || (reps !== null && sets > MOST_SETS) || (reps !== null && (reps < 1 || reps > 9999 || !Number.isInteger(reps)))) return null;
    const g: SetGroup = { sets, reps, timed: Boolean(m.time), kg: null }, at = m.at?.trim();
    if (m.weight !== undefined) {
      // A bare number after "@" is a weight only above 10: "@8" is how people write effort.
      if (!m.unit && !(at === "@" && Number(m.weight) > 10)) return null;
      if (m.unit ? /lb/i.test(m.unit) : inPounds) g.lb = true;
      g.kg = weightTyped(Number(m.weight), g.lb);
    }
    const alone = m.sets === undefined && m.at === undefined && m.weight === undefined;
    if (alone) { bare.push(g); continue; }
    if (m.sets === undefined && m.at !== undefined) {
      // The weight at the end of "8,8,6 60kg" is for all three. By itself, "2 100kg" could mean anything.
      if ((items.length === 1 && at !== "@") || (held && bare.length)) return null;
      groups.push(...bare.map((b) => weighed(b, g)));
      bare = [];
    }
    if (bare.length && !held) return null;
    groups.push(...bare.map((b) => weighed(b, held!)), g);
    bare = [];
    held = m.at === undefined && m.weight !== undefined ? g : null;
  }
  // "60kg x 8, 8, 6" keeps its weight. Numbers with no weight anywhere are bodyweight sets, if that is all there is.
  const like = held;
  if (bare.length && !like && (groups.length || bare.length < 2 || tail)) return null;
  groups.push(...bare.map((b) => (like ? weighed(b, like) : b)));
  return { groups: joined(groups), ...(tail.trim() ? { comment: tail.trim() } : {}) };
}

/** "80x5" is a weight and its reps, not eighty sets. */
export const MOST_SETS = 20;
const weighed = (set: SetGroup, like: SetGroup): SetGroup => ({ ...set, kg: like.kg, ...(like.lb ? { lb: true as const } : {}) });

/** Runs of equal sets become one. No more in one than would be read back as sets. */
function joined(groups: readonly SetGroup[]): SetGroup[] {
  const out: SetGroup[] = [];
  for (const g of groups) {
    const last = out.at(-1);
    if (last && last.reps === g.reps && last.timed === g.timed && last.kg === g.kg && last.lb === g.lb && last.sets + g.sets <= MOST_SETS) last.sets += g.sets;
    else out.push({ ...g });
  }
  return out;
}

const withGroups = (name: string, [first, ...more]: SetGroup[], comment?: string): RoutineLine =>
  ({ name, ...first, ...(more.length ? { more } : {}), ...(comment ? { comment } : {}) });

/** One line, when it is clearly an exercise and its sets. Null when in any doubt, so it stays the words you typed. */
export function readLine(line: string): RoutineLine | null {
  for (const at of line.matchAll(/\s+(?=\d)/g)) {
    const name = line.slice(0, at.index);
    if (NOTATION.test(name)) return null;
    if (!/\p{L}/u.test(name)) continue;
    const read = readSets(line.slice(at.index + at[0].length));
    if (read) return withGroups(name, read.groups, read.comment);
  }
  return null;
}

/** How a routine line was read before sets could differ. Still has the last word, so nothing saved changes meaning. */
const PLAIN = /^(.*?\S)\s+(\d{1,2})\s*(?:[x×]\s*(\d{1,4})(s)?|sets)(?:\s+(\d{1,4}(?:\.\d{1,3})?)\s*kg)?$/i;

export function parseRoutine(text: string): RoutineLine[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const read = readLine(line);
    if (read) return read;
    const m = PLAIN.exec(line);
    return m && Number(m[2]) && Number(m[3] ?? 1) ? { name: m[1], sets: Number(m[2]), reps: m[3] ? Number(m[3]) : null, timed: Boolean(m[4]), kg: m[5] ? Number(m[5]) : null }
      : { name: line, sets: null, reps: null, timed: false, kg: null };
  });
}

/* ---------------------------------------------------------------- writing */

/** The line's runs of equal sets. */
export const groupsOf = (l: RoutineLine): SetGroup[] =>
  l.sets ? [{ sets: l.sets, reps: l.reps, timed: l.timed, kg: l.kg, ...(l.lb ? { lb: true as const } : {}) }, ...(l.more ?? [])] : [];

const groupText = (g: SetGroup) => {
  const weight = weightShown(g);
  return `${g.reps ? `${g.sets}x${g.reps}${g.timed ? "s" : ""}` : `${g.sets} set${g.sets === 1 ? "" : "s"}`}${weight ? ` ${weight}${g.lb ? "lb" : "kg"}` : ""}`;
};

export function lineText(l: RoutineLine): string {
  const comment = l.comment?.trim() ?? "";
  return [l.name.trim(), joined(groupsOf(l)).map(groupText).join(", ")].filter(Boolean).join(" ") + (comment && !/^[,;:.!]/.test(comment) ? " " : "") + comment;
}

export const routineText = (lines: readonly RoutineLine[]) => lines.filter((l) => l.name.trim()).map(lineText).join("\n");

/* --------------------------------------------------- one row for each set */

export const rowsOf = (l: RoutineLine): OneSet[] =>
  groupsOf(l).flatMap(({ sets, ...one }) => Array.from({ length: sets }, () => ({ ...one })));

/** The line with these sets instead. */
export function withRows<T extends RoutineLine>(l: T, rows: readonly OneSet[]): T {
  const [first, ...more] = joined(rows.map((r) => ({ sets: 1, ...r })));
  return { ...l, ...(first ?? { sets: null, reps: null, timed: false, kg: null }), lb: first?.lb, more: more.length ? more : undefined };
}

/**
 * A routine is text, "Bench press 3x8 60kg" on each line, because that is what the workout log fills in.
 * The editor reads each line into its parts and writes the same text back. A line that isn't shaped like
 * that ("Warm up first") is kept word for word.
 */
export type RoutineLine = { name: string; sets: number | null; reps: number | null; /** The second number is seconds held, not reps. */ timed: boolean; kg: number | null };

export const NEW_LINE: RoutineLine = { name: "", sets: 3, reps: 8, timed: false, kg: null };

const LINE = /^(.*?\S)\s+(\d{1,2})\s*(?:[x×]\s*(\d{1,4})(s)?|sets)(?:\s+(\d{1,4}(?:\.\d{1,3})?)\s*kg)?$/i;

export function parseRoutine(text: string): RoutineLine[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = LINE.exec(line);
    return m ? { name: m[1], sets: Number(m[2]), reps: m[3] ? Number(m[3]) : null, timed: Boolean(m[4]), kg: m[5] ? Number(m[5]) : null }
      : { name: line, sets: null, reps: null, timed: false, kg: null };
  });
}

export const lineText = (l: RoutineLine) =>
  [l.name.trim(), l.sets ? (l.reps ? `${l.sets}x${l.reps}${l.timed ? "s" : ""}` : `${l.sets} sets`) : "", l.sets && l.kg ? `${l.kg}kg` : ""].filter(Boolean).join(" ");

export const routineText = (lines: readonly RoutineLine[]) => lines.filter((l) => l.name.trim()).map(lineText).join("\n");

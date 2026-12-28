import { lineText, readLine, type RoutineLine } from "@/lib/fitness/routine-text";

/**
 * A workout is stored as one text. While you edit it, its exercises are rows and all the rest is a note. Each row
 * remembers how many lines of the note come before it, so putting them together again gives the same text.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
export type WorkoutRow = RoutineLine & { /** Its line exactly as it was, until you change it. */ raw?: string; at: number; /** Blank lines under it. */ gap: number };
export type WorkoutParts = { rows: WorkoutRow[]; note: string };

export function splitWorkout(text: string): WorkoutParts {
  const rows: WorkoutRow[] = [], note: string[] = [];
  for (const raw of text.split("\n")) {
    const line = readLine(raw.trim()), above = rows.at(-1);
    if (line) rows.push({ ...line, raw, at: note.length, gap: 0 });
    else if (!raw.trim() && above?.at === note.length) above.gap++;
    else note.push(raw);
  }
  return { rows, note: note.join("\n") };
}

export function joinWorkout({ rows, note }: WorkoutParts): string {
  const words = note ? note.split("\n") : [], out: string[] = [];
  let used = 0;
  for (const r of rows) {
    while (used < Math.min(r.at, words.length)) out.push(words[used++]);
    if (r.name.trim()) out.push(r.raw ?? lineText(r)); // nothing to write until it has a name
    for (let n = 0; n < r.gap; n++) out.push("");
  }
  return [...out, ...words.slice(used)].join("\n");
}

/** The note rewritten, with each exercise still under the line it was under. */
export function withNote({ rows, note }: WorkoutParts, next: string): WorkoutParts {
  const before = note.split("\n"), after = next.split("\n");
  let same = 0;
  while (same < before.length && same < after.length && before[same] === after[same]) same++;
  return { note: next, rows: rows.map((r) => (r.at <= same ? r : { ...r, at: Math.max(same, r.at + after.length - before.length) })) };
}

/** One more exercise with one empty set, straight after the last. */
export function withNewRow({ rows, note }: WorkoutParts): WorkoutParts {
  const last = rows.at(-1);
  return { note, rows: [...rows.map((r) => (r === last ? { ...r, gap: 0 } : r)), { name: "", sets: 1, reps: null, timed: false, kg: null, at: last?.at ?? 0, gap: last?.gap ?? 0 }] };
}

/** The exercises typed into the note become rows too, each where it was written. A row with no name yet stays, at the end. */
export function withTypedRows(parts: WorkoutParts): WorkoutParts {
  const { rows, note } = splitWorkout(joinWorkout(parts)), at = rows.at(-1)?.at ?? 0;
  return { note, rows: [...rows, ...parts.rows.filter((r) => !r.name.trim()).map((r) => ({ ...r, at, gap: 0 }))] };
}

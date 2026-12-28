import { describe, expect, it } from "vitest";
import { withRows } from "./routine-text";
import { joinWorkout, splitWorkout, withNewRow, withNote, withTypedRows, type WorkoutParts, type WorkoutRow } from "./workout-parts";

const TEXT = "Warmed up\nBench press: 3 x 8 @ 60 kg, slow\nFelt strong\nDips 3x8\n\nShoulder felt better.\n\nSlept badly";
const change = (p: WorkoutParts, at: number, patch: Partial<WorkoutRow>) => ({ ...p, rows: p.rows.map((r, i) => (i === at ? { ...r, ...patch, raw: undefined } : r)) });

describe("a workout as rows and a note", () => {
  it("takes the exercises out and leaves the rest as the note", () => {
    const { rows, note } = splitWorkout(TEXT);
    expect(rows.map((r) => [r.name, r.sets, r.reps, r.kg, r.comment])).toEqual([["Bench press:", 3, 8, 60, ", slow"], ["Dips", 3, 8, null, undefined]]);
    expect(note).toBe("Warmed up\nFelt strong\nShoulder felt better.\n\nSlept badly");
  });
  it("splitting and joining changes nothing", () => {
    const lines = ["Bench press 3x8 60kg", "  - Dips 1x8, 1x6 ", "Felt strong", "", "", "Squat 5x5 100kg then 3x3 110kg", "Plank 60s"];
    for (const text of [TEXT, "", "Just a note", "Bench 3x8"]) expect(joinWorkout(splitWorkout(text))).toBe(text);
    // Every order of up to five of them. Saving trims the ends, so only what is between them counts.
    for (let n = 0; n < lines.length ** 5; n += 3) {
      const text = [1, 7, 49, 343, 2401].map((p) => lines[Math.floor(n / p) % 7]).join("\n").trim();
      expect(joinWorkout(splitWorkout(text))).toBe(text);
    }
  });
  it("changing one exercise leaves every other line as it was", () => {
    const parts = splitWorkout(TEXT), dips = parts.rows[1];
    expect(joinWorkout(change(parts, 1, withRows(dips, [{ reps: 8, timed: false, kg: 10 }, { reps: 6, timed: false, kg: 12.5 }])))).toBe(TEXT.replace("Dips 3x8", "Dips 1x8 10kg, 1x6 12.5kg"));
    expect(joinWorkout(change(parts, 0, { name: "Bench press" }))).toBe(TEXT.replace("Bench press: 3 x 8 @ 60 kg, slow", "Bench press 3x8 60kg, slow"));
    expect(joinWorkout({ ...parts, rows: parts.rows.slice(1) })).toBe(TEXT.replace("Bench press: 3 x 8 @ 60 kg, slow\n", ""));
  });
  it("a new exercise goes under the last one, above the note", () => {
    const named = (text: string) => { const p = withNewRow(splitWorkout(text)); return joinWorkout(change(p, p.rows.length - 1, { name: "Rows", reps: 8 })); };
    expect(named("Bench 3x8\n\nFelt strong")).toBe("Bench 3x8\nRows 1x8\n\nFelt strong");
    expect(named("Felt strong")).toBe("Rows 1x8\nFelt strong");
    expect(named("")).toBe("Rows 1x8");
    expect(joinWorkout(withNewRow(splitWorkout("Bench 3x8\n\nFelt strong")))).toBe("Bench 3x8\n\nFelt strong"); // no name yet, so not there yet
  });
  it("rewriting the note keeps each exercise under the line it was under, and keeps all the words", () => {
    const parts = splitWorkout("Felt strong\nBench 3x8\nTired\nDips 3x8");
    expect(joinWorkout(withNote(parts, "Felt good\nTired"))).toBe("Felt good\nBench 3x8\nTired\nDips 3x8");
    expect(joinWorkout(withNote(parts, "New first\nFelt strong\nTired"))).toBe("New first\nFelt strong\nBench 3x8\nTired\nDips 3x8");
    expect(joinWorkout(withNote(parts, "Felt strong\nTired\nand sore"))).toBe("Felt strong\nBench 3x8\nTired\nDips 3x8\nand sore");
    expect(joinWorkout(withNote(parts, ""))).toBe("Bench 3x8\nDips 3x8");
    expect(joinWorkout(withNote(withNote(parts, ""), "Back"))).toMatch(/^(Back\n)?Bench 3x8\n(Back\n)?Dips 3x8(\nBack)?$/);
  });
  it("sets typed into the note stay in it until you ask", () => {
    const parts = withNote(splitWorkout("Bench 3x8"), "Squat 5x5 100kg");
    expect(parts.rows).toHaveLength(1);
    expect(withTypedRows(parts)).toMatchObject({ note: "", rows: [{ name: "Bench" }, { name: "Squat", kg: 100 }] });
    const unnamed = change(withNewRow(parts), 1, { kg: 40 });
    expect(withTypedRows(unnamed).rows.map((r) => [r.name, r.kg])).toEqual([["Bench", null], ["Squat", 100], ["", 40]]);
  });
});

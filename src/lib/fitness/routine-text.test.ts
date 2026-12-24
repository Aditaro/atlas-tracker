import { describe, expect, it } from "vitest";
import { parseRoutine, routineText } from "./routine-text";

describe("routine text", () => {
  it("reads sets, reps, seconds and weight", () => {
    expect(parseRoutine("Bench press 3x8 60kg\nPlank 3 x 45s\nRows 4 sets 52.5 kg")).toEqual([
      { name: "Bench press", sets: 3, reps: 8, timed: false, kg: 60 },
      { name: "Plank", sets: 3, reps: 45, timed: true, kg: null },
      { name: "Rows", sets: 4, reps: null, timed: false, kg: 52.5 },
    ]);
  });
  it("never loses a line it can't read", () => {
    for (const line of ["Warm up first", "Pull ups 3x8-10", "3x8", "Bench 3x8 60kg slow", "Curl 21s 2x", "5x5 squats"]) expect(routineText(parseRoutine(line))).toBe(line);
  });
  it("reading back what it wrote changes nothing", () => {
    const text = "Bench press 3x8 60kg\nPlank 3x45s\nRows 4 sets 52.5kg\nShoulder first\nDips 3x12";
    expect(routineText(parseRoutine(text))).toBe(text);
    expect(routineText([{ name: "  ", sets: 3, reps: 8, timed: false, kg: null }])).toBe("");
  });
});

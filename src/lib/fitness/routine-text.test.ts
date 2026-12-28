import { describe, expect, it } from "vitest";
import { groupsOf, lineText, parseRoutine, readLine, routineText, rowsOf, withRows, type RoutineLine } from "./routine-text";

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

const g = (sets: number, reps: number | null, kg: number | null = null, timed = false) => ({ sets, reps, timed, kg });
const sets = (line: string) => { const read = readLine(line); return read && { name: read.name, sets: groupsOf(read).map((s) => ({ sets: s.sets, reps: s.reps, timed: s.timed, kg: s.kg === null ? null : Math.round(s.kg * 1000) / 1000 })) }; };
/** What a line means: its sets one by one, ignoring how they are grouped. */
const meaning = (line: string) => { const read = readLine(line); return read && [read.name, read.comment ?? "", rowsOf(read).map((s) => [s.reps, s.timed, s.kg === null ? 0 : Math.round(s.kg * 100) / 100])]; };

describe("sets that differ", () => {
  it("reads and writes them on one line", () => {
    const line = "Bench press 1x8 60kg, 1x8 62.5kg, 1x6 65kg";
    expect(sets(line)).toEqual({ name: "Bench press", sets: [g(1, 8, 60), g(1, 8, 62.5), g(1, 6, 65)] });
    expect(routineText(parseRoutine(line))).toBe(line);
    expect(routineText(parseRoutine("Bench press 1x8 60kg, 1x8 60kg, 1x6 65kg"))).toBe("Bench press 2x8 60kg, 1x6 65kg");
    expect(routineText(parseRoutine("Bench press 1x8 60kg, 1x8 60kg, 1x8 60kg"))).toBe("Bench press 3x8 60kg");
  });
  it("reads the ways people type them", () => {
    const cases: [string, ReturnType<typeof g>[]][] = [
      ["60kg x 8, 65kg x 6", [g(1, 8, 60), g(1, 6, 65)]], ["8@60, 6@65", [g(1, 8, 60), g(1, 6, 65)]], ["8@60kg; 6 @ 65 kg", [g(1, 8, 60), g(1, 6, 65)]],
      ["8,8,6 60kg", [g(2, 8, 60), g(1, 6, 60)]], ["8, 8, 6 @ 60", [g(2, 8, 60), g(1, 6, 60)]], ["60kg x 8, 8, 6", [g(2, 8, 60), g(1, 6, 60)]], ["8 60kg, 6 65kg", [g(1, 8, 60), g(1, 6, 65)]],
      ["60kg x 8, 8, 65kg x 6", [g(2, 8, 60), g(1, 6, 65)]], ["3x8@60", [g(3, 8, 60)]], ["3 x 8 reps at 60 kg", [g(3, 8, 60)]], ["3x8x60kg", [g(3, 8, 60)]], ["60KG×8", [g(1, 8, 60)]],
      ["2x5 100lb, 1x3 110.5 lbs", [g(2, 5, 45.359), g(1, 3, 50.122)]], ["8@135lb, 6@145", [g(1, 8, 61.235), g(1, 6, 65.771)]], ["1x8 62.375kg", [g(1, 8, 62.375)]],
      ["10, 8, 6", [g(1, 10), g(1, 8), g(1, 6)]], ["3x12", [g(3, 12)]], ["1 set", [g(1, null)]], ["2 sets 50kg, 1x5 60kg", [g(2, null, 50), g(1, 5, 60)]],
      ["45s, 30s", [g(1, 45, null, true), g(1, 30, null, true)]], ["3x1min", [g(3, 60, null, true)]], ["2 x 1.5 min 10kg", [g(2, 90, 10, true)]], ["1x60 sec, 1x45s", [g(1, 60, null, true), g(1, 45, null, true)]],
    ];
    expect(cases.map(([typed]) => [typed, sets(`Some move ${typed}`)])).toEqual(cases.map(([typed, s]) => [typed, { name: "Some move", sets: s }]));
  });
  it("keeps what you wrote after them", () => {
    for (const line of ["Bench 3x8 60kg slow", "Bench 3x8 60kg, last one hard", "Dips 2x8, 1x6 (each side)", "- Rows: 3x8 60kg - easy", "Plank 3x45s."]) {
      expect(readLine(line)).not.toBeNull();
      expect(lineText(readLine(line)!)).toBe(line);
    }
    expect(readLine("Bench 3x8 60kg, last one hard")).toMatchObject({ name: "Bench", sets: 3, comment: ", last one hard" });
  });
  it("leaves a line alone when in doubt", () => {
    for (const line of ["", "Shoulder felt better", "Slept 8 hours", "Slept 7, 8 hours", "Felt 8/10", "Bench", "3x8", "3x8 60kg", "Bench 8", "Plank 60s", "Leg press machine 2 100kg", "Bench 3x8 @8", "Bench 3x5@80%", "Bench 3x8 60", "Pull ups 3x8-10", "Bench 3x8 60kg @8", "Rows 3x20m",
      "Squat 5x5 100kg then 3x3 110kg", "Bench 3x8, Squat 5x5", "Bench 60kg 3x8", "Bench 3x8 60kg rest 90s", "8@60, 6", "Bench 8@60, 6", "Bench 60x8, 65", "Bench 0x8", "Bench 3x0", "Bench 1x200min", "Bench 80x5", "Bench 60x8, 65x6", "Bodyweight 82,5", "Steps 12,500", "Squat 5x5 @ 75 %"]) expect([line, readLine(line)]).toEqual([line, null]);
    for (const line of ["Dips 0x8", "Dips 3x0"]) expect(routineText(parseRoutine(line))).toBe(line);
  });
  it("one row for each set, and back", () => {
    const line = readLine("Bench 2x8 60kg, 1x6 65kg slow")!, rows = rowsOf(line);
    expect(rows).toEqual([{ reps: 8, timed: false, kg: 60 }, { reps: 8, timed: false, kg: 60 }, { reps: 6, timed: false, kg: 65 }]);
    expect(lineText(withRows(line, [...rows, rows[2]]))).toBe("Bench 2x8 60kg, 2x6 65kg slow");
    expect(lineText(withRows(line, rows.slice(0, 2)))).toBe("Bench 2x8 60kg slow");
    expect(lineText(withRows(line, []))).toBe("Bench slow");
    expect(lineText(withRows(readLine("Bench 1x8 100lb, 1x6 50kg")!, [{ reps: 6, timed: false, kg: 50 }]))).toBe("Bench 1x6 50kg");
    const many = lineText(withRows(line, Array.from({ length: 150 }, () => rows[0])));
    expect(many).toBe(`Bench ${"20x8 60kg, ".repeat(7)}10x8 60kg slow`);
    expect(rowsOf(readLine(many)!)).toHaveLength(150);
  });
  it("a weight in pounds stays in pounds", () => {
    for (let lb = 0.5; lb < 1000; lb += 0.5) expect(lineText(readLine(`Bench 1x8 ${lb}lb, 1x6 ${lb}kg`)!)).toBe(`Bench 1x8 ${lb}lb, 1x6 ${lb}kg`);
  });
});

describe("over many made-up lines", () => {
  let seed = 7;
  const next = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const one = <T,>(of: readonly T[]) => of[next(of.length)];
  const NAMES = ["Bench press", "Squat", "Leg press machine 2", "21s curl", "- Rows:", "2. Incline 30 db press", "Klimmzüge", "Farmer's walk (each side)", "Press, seated", "Row 5"];
  const COMMENTS = ["", "", "", " slow", ", last one hard", " (each side)", " - easy", "; felt strong.", " superset with rows"];
  const weight = () => `${next(300)}${one(["", ".5", ".25", ".375"])}${one(["kg", " kg", "lb", " lbs", "KG"])}`;
  const item = () => one([() => `${1 + next(9)}x${1 + next(30)}`, () => `${1 + next(9)}x${1 + next(30)} ${weight()}`, () => `${1 + next(9)} x ${1 + next(30)} @ ${weight()}`, () => `${1 + next(9)}x${1 + next(90)}s ${weight()}`, () => `${weight()} x ${1 + next(30)}`,
    () => `${1 + next(30)}@${11 + next(200)}`, () => `${1 + next(30)}, ${1 + next(30)} ${weight()}`, () => `${2 + next(8)} sets ${weight()}`, () => `${1 + next(4)}x${1 + next(5)}min`])();

  it("writing back what was read means the same, and settles at once", () => {
    let read = 0;
    const wrong: string[] = [], same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    for (let i = 0; i < 5000; i++) {
      const line = `${one(NAMES)} ${Array.from({ length: 1 + next(4) }, item).join(one([", ", ",", "; "]))}${one(COMMENTS)}`, was = readLine(line);
      if (!was) continue;
      read++;
      const written = lineText(was), again = readLine(written);
      if (!again || lineText(again) !== written || !same(meaning(written), meaning(line)) || !same(rowsOf(withRows(was, rowsOf(was))), rowsOf(was))) wrong.push(line);
    }
    expect(wrong).toEqual([]);
    expect(read).toBeGreaterThan(3500);
  });
  it("lines written before sets could differ still mean what they did", () => {
    // The reader as it was in 0.8.
    const OLD = /^(.*?\S)\s+(\d{1,2})\s*(?:[x×]\s*(\d{1,4})(s)?|sets)(?:\s+(\d{1,4}(?:\.\d{1,3})?)\s*kg)?$/i;
    for (let i = 0; i < 3000; i++) {
      const line = `${one([...NAMES, "Bench 60kg", "5x5 squat"])} ${1 + next(99)}${one([`x${1 + next(9999)}`, ` x ${1 + next(30)}`, `x${1 + next(90)}s`, " sets"])}${one(["", ` ${1 + next(300)}kg`, ` ${next(300)}.5 kg`])}`, m = OLD.exec(line)!;
      expect(parseRoutine(line)).toEqual([{ name: m[1], sets: Number(m[2]), reps: m[3] ? Number(m[3]) : null, timed: Boolean(m[4]), kg: m[5] ? Number(m[5]) : null }]);
    }
  });
  it("never loses a line of any shape", () => {
    const BITS = ["Bench", "3", "x", "8", "60", "kg", "lb", ",", " ", " ", "@", "s", "sets", "slow", "/", "-", "10", ".", "(", "min", "at", "reps", "62.5", ":"];
    const wrong: string[] = [], shape = (l: RoutineLine) => JSON.stringify([l.name, l.sets, l.comment, rowsOf(l)]);
    for (let i = 0; i < 10000; i++) {
      const line = Array.from({ length: 1 + next(12) }, () => one(BITS)).join("").trim();
      if (!line) continue;
      const [was] = parseRoutine(line);
      if (shape(was) !== shape(parseRoutine(lineText(was))[0])) wrong.push(line);
    }
    expect(wrong).toEqual([]);
  });
});

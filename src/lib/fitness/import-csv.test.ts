import { describe, expect, it } from "vitest";

import {
  columnMap,
  detectDateOrder,
  detectSource,
  groupWorkouts,
  LB_TO_KG,
  matchExercise,
  parseCSV,
  parseWhen,
  parseWorkoutCSV,
} from "./import-csv";

/* Real export headers, verbatim. If one of these changes upstream, the test
   that breaks tells you which app moved. */

const HEVY = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Evening Workout,2026-08-01 18:00:00,2026-08-01 19:05:00,,Bench Press (Barbell),,,0,warmup,40,10,,,
Evening Workout,2026-08-01 18:00:00,2026-08-01 19:05:00,,Bench Press (Barbell),,,1,normal,80,8,,,8
Evening Workout,2026-08-01 18:00:00,2026-08-01 19:05:00,,Bench Press (Barbell),,,2,normal,80,7,,,9
Evening Workout,2026-08-01 18:00:00,2026-08-01 19:05:00,,Running,,,0,normal,,,5.2,1800,
`;

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-08-02 07:30:00,Push Day,55m,Barbell Bench Press,1,80,8,,,,,
2026-08-02 07:30:00,Push Day,55m,Barbell Bench Press,2,80,8,,,"felt heavy",,8.5
2026-08-02 07:30:00,Push Day,55m,Overhead Press,1,45,10,,,,,
`;

const FITNOTES = `Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment
2026-08-03,Squat,Legs,100,kg,5,,,,
2026-08-03,Squat,Legs,100,kg,5,,,,
2026-08-03,Bench Press,Chest,175,lbs,5,,,,
`;

describe("parseCSV", () => {
  it("splits plain rows", () => {
    expect(parseCSV("a,b\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps a comma inside a quoted field", () => {
    // Notes fields really do contain commas.
    expect(parseCSV('a,b\n"one, two",3\n')).toEqual([
      ["a", "b"],
      ["one, two", "3"],
    ]);
  });

  it("reads a doubled quote as a literal quote", () => {
    expect(parseCSV('a\n"he said ""go"""\n')).toEqual([["a"], ['he said "go"']]);
  });

  it("keeps a newline inside a quoted field", () => {
    expect(parseCSV('a,b\n"line one\nline two",2\n')).toEqual([
      ["a", "b"],
      ["line one\nline two", "2"],
    ]);
  });

  it("handles CRLF", () => {
    expect(parseCSV("a,b\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("does not invent a row from a trailing newline", () => {
    expect(parseCSV("a,b\n1,2\n")).toHaveLength(2);
    expect(parseCSV("a,b\n1,2")).toHaveLength(2);
  });
});

describe("detectSource", () => {
  it("names each app from its header", () => {
    expect(detectSource(parseCSV(HEVY)[0])).toBe("hevy");
    expect(detectSource(parseCSV(STRONG)[0])).toBe("strong");
    expect(detectSource(parseCSV(FITNOTES)[0])).toBe("fitnotes");
  });

  it("admits when it does not recognise the file", () => {
    expect(detectSource(["when", "what", "how much"])).toBe("unknown");
  });
});

describe("columnMap", () => {
  it("prefers an explicit kg column over a generic weight one", () => {
    // FitNotes 2 ships both; picking `weight` would silently import pounds.
    const header = ["Date", "Exercise", "Weight (kg)", "Weight (lbs)", "Reps"];
    const map = columnMap(header);
    expect(header[map.weightKg!]).toBe("Weight (kg)");
    expect(header[map.weightLb!]).toBe("Weight (lbs)");
  });

  it("matches past punctuation and spacing", () => {
    const map = columnMap(["Date", "Exercise", "Distance (km)", "Reps Completed"]);
    expect(map.distance).toBe(2);
    expect(map.reps).toBe(3);
  });

  it("never lets the generic weight alias swallow the pounds column", () => {
    // If it did, a pounds column would import as kilograms at 2.2x the load.
    const header = ["Date", "Exercise", "Weight (lbs)", "Reps"];
    const map = columnMap(header);
    expect(map.weightLb).toBe(2);
    expect(map.weightKg).toBeUndefined();
  });

  it("finds columns whatever the app calls them", () => {
    expect(columnMap(parseCSV(HEVY)[0]).exercise).toBe(4);
    expect(columnMap(parseCSV(STRONG)[0]).exercise).toBe(3);
    expect(columnMap(parseCSV(FITNOTES)[0]).exercise).toBe(1);
  });
});

describe("parseWhen", () => {
  it("reads the shapes these apps actually write", () => {
    expect(parseWhen("2026-08-24")).toBe("2026-08-24");
    expect(parseWhen("2026-08-24 18:30:00")).toBe("2026-08-24");
    expect(parseWhen("2026-08-24T18:30:00Z")).toBe("2026-08-24");
    expect(parseWhen("24/08/2026")).toBe("2026-08-24");
    expect(parseWhen("Aug 24, 2026")).toBe("2026-08-24");
  });

  it("keeps the day the file says, not the day UTC would make it", () => {
    // `new Date("2026-08-24")` is midnight UTC, which is the 23rd in half the
    // world. Parsing the parts is the whole point.
    expect(parseWhen("2026-08-24T23:30:00+05:30")).toBe("2026-08-24");
  });

  it("returns null rather than guessing", () => {
    expect(parseWhen("last tuesday")).toBeNull();
    expect(parseWhen("")).toBeNull();
  });

  it("refuses a date that does not exist", () => {
    /*
     * The wire schema used to shape-check with a regex, so "2026-24-08" sailed
     * through, reached Postgres, and aborted the whole import with nothing
     * pointing at the offending row.
     */
    expect(parseWhen("2026-13-01")).toBeNull();
    expect(parseWhen("2026-02-30")).toBeNull();
    expect(parseWhen("32/01/2026")).toBeNull();
  });

  it("reads a US date as US when told to", () => {
    expect(parseWhen("08/24/2026", "mdy")).toBe("2026-08-24");
    expect(parseWhen("12/31/2026", "mdy")).toBe("2026-12-31");
    // And day-first is still day-first.
    expect(parseWhen("24/08/2026", "dmy")).toBe("2026-08-24");
  });

  it("does not silently invent a date in the wrong order", () => {
    // 08/24 cannot be day-first — there is no 24th month.
    expect(parseWhen("08/24/2026", "dmy")).toBeNull();
  });
});

describe("detectDateOrder", () => {
  it("proves day-first from a day above 12", () => {
    expect(detectDateOrder(["01/02/2026", "24/08/2026"])).toBe("dmy");
  });

  it("proves month-first from a day above 12 in second place", () => {
    expect(detectDateOrder(["01/02/2026", "08/24/2026"])).toBe("mdy");
  });

  it("defaults to day-first when every date is ambiguous", () => {
    // Nothing in the file can settle it; day-first is what most of the world
    // writes, and the ISO exporters never reach this branch anyway.
    expect(detectDateOrder(["01/02/2026", "03/04/2026"])).toBe("dmy");
  });

  it("decides for the whole file, so one clear date settles the rest", () => {
    const us = `Date,Exercise,Weight,Reps
08/24/2026,Squat,100,5
09/05/2026,Squat,100,5
`;
    // The second date is ambiguous on its own; the first proves the file.
    expect(parseWorkoutCSV(us).sets.map((s) => s.date)).toEqual([
      "2026-08-24",
      "2026-09-05",
    ]);
  });
});

describe("parseWorkoutCSV", () => {
  it("reads dates the way each app writes them", () => {
    for (const [text, want] of [["12 Nov 2026, 18:00", "2026-11-12"], ["3 September 2026, 7:05", "2026-09-03"], ["1 Jan 2026", "2026-01-01"], ["Nov 12, 2026", "2026-11-12"], ["31 Feb 2026, 10:00", null], ["12 Foo 2026", null]] as const) expect(parseWhen(text), text).toBe(want);
  });
  it("reads a Hevy export", () => {
    const result = parseWorkoutCSV(HEVY);
    expect(result.source).toBe("hevy");
    expect(result.sets).toHaveLength(4);

    const [warmup, working] = result.sets;
    expect(warmup).toMatchObject({ kind: "warmup", weightKg: 40, reps: 10 });
    expect(working).toMatchObject({ kind: "normal", weightKg: 80, reps: 8, rpe: 8 });
  });

  it("converts Hevy's kilometres to metres", () => {
    const run = parseWorkoutCSV(HEVY).sets.find((s) => s.exerciseName === "Running")!;
    expect(run.distanceM).toBe(5200);
    expect(run.durationS).toBe(1800);
  });

  it("reads a Strong export, including the RPE it records", () => {
    const result = parseWorkoutCSV(STRONG);
    expect(result.source).toBe("strong");
    expect(result.sets).toHaveLength(3);
    expect(result.sets[1].rpe).toBe(8.5);
    expect(result.sets[0].workout).toBe("Push Day");
  });

  it("normalises set order to zero-based whatever the app counts from", () => {
    // Strong counts from 1, Hevy from 0. Both must land on the same axis.
    expect(parseWorkoutCSV(STRONG).sets.map((s) => s.setIndex)).toEqual([0, 1, 0]);
    expect(
      parseWorkoutCSV(HEVY)
        .sets.filter((s) => s.exerciseName.startsWith("Bench"))
        .map((s) => s.setIndex),
    ).toEqual([0, 1, 2]);
  });

  it("converts FitNotes pounds to kilograms", () => {
    const result = parseWorkoutCSV(FITNOTES);
    expect(result.source).toBe("fitnotes");
    const bench = result.sets.find((s) => s.exerciseName === "Bench Press")!;
    expect(bench.weightKg).toBeCloseTo(175 * LB_TO_KG, 3);
    // And leaves the kilogram rows alone.
    expect(result.sets[0].weightKg).toBe(100);
  });

  it("numbers repeated sets when the export has no set column", () => {
    // FitNotes writes one identical row per set and never says which is which.
    const squats = parseWorkoutCSV(FITNOTES).sets.filter(
      (s) => s.exerciseName === "Squat",
    );
    expect(squats.map((s) => s.setIndex)).toEqual([0, 1]);
  });

  it("reports what it could not read instead of dropping it", () => {
    const broken = `Date,Exercise,Weight,Reps
not a date,Squat,100,5
2026-08-01,,100,5
2026-08-01,Squat,,
2026-08-01,Squat,100,5
`;
    const result = parseWorkoutCSV(broken);
    expect(result.sets).toHaveLength(1);
    expect(result.skipped.map((s) => s.line)).toEqual([2, 3, 4]);
    expect(result.skipped[0].reason).toMatch(/date/i);
    expect(result.skipped[1].reason).toMatch(/exercise/i);
    expect(result.skipped[2].reason).toMatch(/nothing/i);
  });

  it("says so when the file is not a set log at all", () => {
    const result = parseWorkoutCSV("name,email\nAda,ada@example.com\n");
    expect(result.sets).toHaveLength(0);
    expect(result.skipped[0].reason).toMatch(/date and exercise/i);
  });

  it("handles an empty file without throwing", () => {
    expect(parseWorkoutCSV("").sets).toEqual([]);
    expect(parseWorkoutCSV("Date,Exercise\n").sets).toEqual([]);
  });

  it("lists the distinct exercises in first-seen order", () => {
    expect(parseWorkoutCSV(HEVY).exerciseNames).toEqual([
      "Bench Press (Barbell)",
      "Running",
    ]);
  });
});

describe("number formats", () => {
  it("reads a European decimal comma as a decimal", () => {
    // These fields are quoted precisely so the comma survives the split, so
    // the values really do arrive. Stripping it makes 92.5 kg into 925 kg.
    const csv = `Date,Exercise,Weight,Reps\n2026-08-01,Squat,"92,5",5\n`;
    expect(parseWorkoutCSV(csv).sets[0].weightKg).toBe(92.5);
  });

  it("still reads a thousands comma as grouping", () => {
    const csv = `Date,Exercise,Weight,Reps,Distance,Distance Unit\n2026-08-01,Run,,,"1,234",m\n`;
    expect(parseWorkoutCSV(csv).sets[0].distanceM).toBe(1234);
  });

  it("reads a bare cardio distance as kilometres, not metres", () => {
    // Strong writes `Distance` with no unit column. Reading 5.2 as metres
    // turns a 5 km run into five metres.
    const csv = `Date,Workout Name,Exercise Name,Set Order,Distance,Seconds\n2026-08-01,Run,Running,1,5.2,1800\n`;
    expect(parseWorkoutCSV(csv).sets[0].distanceM).toBe(5200);
  });

  it("still reads a large bare distance as metres", () => {
    const csv = `Date,Exercise,Distance,Seconds\n2026-08-01,Row,2000,480\n`;
    expect(parseWorkoutCSV(csv).sets[0].distanceM).toBe(2000);
  });

  it("honours an explicit (km) header", () => {
    const csv = `Date,Exercise,Distance (km),Seconds\n2026-08-01,Run,5.2,1800\n`;
    expect(parseWorkoutCSV(csv).sets[0].distanceM).toBe(5200);
  });
});

describe("range checking", () => {
  it("skips and names a row whose numbers cannot be right", () => {
    // "1,250" reads as thousands grouping, giving 1250 kg. The wire schema
    // would reject the WHOLE file for it; the contract is to skip the row.
    const csv = `Date,Exercise,Weight,Reps\n2026-08-01,Squat,"1,250",5\n2026-08-01,Squat,100,5\n`;
    const result = parseWorkoutCSV(csv);
    expect(result.sets).toHaveLength(1);
    expect(result.sets[0].weightKg).toBe(100);
    expect(result.skipped).toEqual([
      { line: 2, reason: "Numbers out of range — check the units on this row" },
    ]);
  });

  it("lets a heavy but plausible lift through", () => {
    const csv = `Date,Exercise,Weight,Reps\n2026-08-01,Deadlift,320,1\n`;
    expect(parseWorkoutCSV(csv).sets[0].weightKg).toBe(320);
  });
});

describe("groupWorkouts", () => {
  it("groups by day and workout title", () => {
    const workouts = groupWorkouts(parseWorkoutCSV(STRONG).sets);
    expect(workouts).toHaveLength(1);
    expect(workouts[0]).toMatchObject({ date: "2026-08-02", name: "Push Day" });
    expect(workouts[0].exercises.map((e) => e.exerciseName)).toEqual([
      "Barbell Bench Press",
      "Overhead Press",
    ]);
  });

  it("makes one session per day when the export has no workout concept", () => {
    const workouts = groupWorkouts(parseWorkoutCSV(FITNOTES).sets);
    expect(workouts).toHaveLength(1);
    expect(workouts[0].name).toBeNull();
    expect(workouts[0].exercises).toHaveLength(2);
  });

  it("keeps two differently-titled sessions on one day apart", () => {
    const twice = `Date,Workout Name,Exercise Name,Set Order,Weight,Reps
2026-08-02,Morning,Squat,1,100,5
2026-08-02,Evening,Bench Press,1,80,5
`;
    expect(groupWorkouts(parseWorkoutCSV(twice).sets)).toHaveLength(2);
  });

  it("returns sessions oldest first", () => {
    const mixed = `Date,Exercise,Weight,Reps
2026-08-05,Squat,100,5
2026-08-01,Squat,100,5
`;
    expect(groupWorkouts(parseWorkoutCSV(mixed).sets).map((w) => w.date)).toEqual([
      "2026-08-01",
      "2026-08-05",
    ]);
  });
});

describe("matchExercise", () => {
  const catalogue = [
    { id: "bench", name: "Barbell Bench Press" },
    { id: "ohp", name: "Overhead Press" },
    { id: "squat", name: "Barbell Back Squat" },
  ];

  it("matches exactly, ignoring case", () => {
    expect(matchExercise("barbell bench press", catalogue)).toBe("bench");
  });

  it("matches across word order and punctuation", () => {
    // Every app names this lift differently.
    expect(matchExercise("Bench Press (Barbell)", catalogue)).toBe("bench");
  });

  it("refuses a near miss rather than filing it wrongly", () => {
    // A wrong match silently files a year of squats under something else.
    expect(matchExercise("Bench Press", catalogue)).toBeNull();
    expect(matchExercise("Front Squat", catalogue)).toBeNull();
    expect(matchExercise("", catalogue)).toBeNull();
  });
});

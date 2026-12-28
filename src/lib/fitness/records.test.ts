import { describe, expect, it } from "vitest";

import { paceOf, recordsFor, recordsAfterDelete, type RecordKind } from "./records";
import type { LoggedEntry, LoggedSet } from "./sets";

const set = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0,
  kind: "normal",
  reps: 5,
  weightKg: 100,
  distanceM: null,
  durationS: null,
  completed: true,
  ...over,
});

const entry = (sets: Partial<LoggedSet>[]): LoggedEntry => ({
  date: "2026-08-01",
  target: null,
  sets: sets.map((s, i) => set({ setIndex: i, ...s })),
});

const kinds = (hits: { kind: RecordKind }[]) => hits.map((h) => h.kind).sort();

describe("paceOf", () => {
  it("is seconds per kilometre", () => {
    // 5 km in 25 minutes = 300 s/km.
    expect(paceOf(set({ distanceM: 5000, durationS: 1500 }))).toBe(300);
  });

  it("needs both a distance and a duration", () => {
    expect(paceOf(set({ distanceM: 5000, durationS: null }))).toBeNull();
    expect(paceOf(set({ distanceM: null, durationS: 1500 }))).toBeNull();
    expect(paceOf(set({ distanceM: 0, durationS: 1500 }))).toBeNull();
  });
});

describe("recordsFor", () => {
  const history = [
    entry([{ weightKg: 90, reps: 5 }, { weightKg: 90, reps: 5 }]),
    entry([{ weightKg: 100, reps: 5 }, { weightKg: 100, reps: 4 }]),
  ];

  it("treats a first ever session as a record from zero", () => {
    const hits = recordsFor([], [set({ weightKg: 60, reps: 5 })]);
    expect(kinds(hits)).toEqual(["1rm", "max_reps", "max_volume", "max_weight"]);
    expect(hits.every((h) => h.previous === 0)).toBe(true);
  });

  it("finds a heavier top set", () => {
    const hits = recordsFor(history, [set({ weightKg: 105, reps: 3 })]);
    const weight = hits.find((h) => h.kind === "max_weight");
    expect(weight).toMatchObject({ value: 105, previous: 100 });
  });

  it("does not call a tie a record", () => {
    // Repeating your best is not beating it.
    const hits = recordsFor(history, [set({ weightKg: 100, reps: 5 })]);
    expect(kinds(hits)).not.toContain("max_weight");
    expect(kinds(hits)).not.toContain("1rm");
  });

  it("finds more reps in a single set", () => {
    const hits = recordsFor(history, [set({ weightKg: 80, reps: 12 })]);
    expect(hits.find((h) => h.kind === "max_reps")).toMatchObject({
      value: 12,
      previous: 5,
    });
  });

  it("names the set responsible", () => {
    const hits = recordsFor(history, [
      set({ setIndex: 0, weightKg: 100, reps: 5 }),
      set({ setIndex: 1, weightKg: 110, reps: 2 }),
    ]);
    expect(hits.find((h) => h.kind === "max_weight")?.setIndex).toBe(1);
  });

  it("compares session volume, not set volume", () => {
    // History's best session is 100×5 + 100×4 = 900.
    const hits = recordsFor(history, [
      set({ weightKg: 80, reps: 6 }),
      set({ setIndex: 1, weightKg: 80, reps: 6 }),
    ]);
    // 960 > 900.
    expect(hits.find((h) => h.kind === "max_volume")).toMatchObject({
      value: 960,
      previous: 900,
    });
  });

  it("ignores warm-ups — a heavy warm-up is not a record", () => {
    const hits = recordsFor(history, [
      set({ kind: "warmup", weightKg: 200, reps: 1 }),
      set({ setIndex: 1, weightKg: 60, reps: 5 }),
    ]);
    expect(kinds(hits)).not.toContain("max_weight");
    expect(kinds(hits)).not.toContain("1rm");
  });

  it("ignores sets that were never ticked", () => {
    const hits = recordsFor(history, [
      set({ weightKg: 200, reps: 5, completed: false }),
    ]);
    expect(hits).toEqual([]);
  });

  it("finds nothing in a session that beat nothing", () => {
    expect(recordsFor(history, [set({ weightKg: 80, reps: 3 })])).toEqual([]);
  });

  describe("pace", () => {
    const runs = [
      entry([{ weightKg: null, reps: null, distanceM: 5000, durationS: 1500 }]),
    ];

    it("counts a FASTER pace as the record — smaller wins", () => {
      const faster = [
        set({ weightKg: null, reps: null, distanceM: 5000, durationS: 1400 }),
      ];
      const hits = recordsFor(runs, faster);
      expect(hits.find((h) => h.kind === "best_pace")).toMatchObject({
        value: 280,
        previous: 300,
      });
    });

    it("does not award a record for a slower run", () => {
      const slower = [
        set({ weightKg: null, reps: null, distanceM: 5000, durationS: 1800 }),
      ];
      expect(kinds(recordsFor(runs, slower))).not.toContain("best_pace");
    });

    it("gives a first run the record from zero", () => {
      const hits = recordsFor(
        [],
        [set({ weightKg: null, reps: null, distanceM: 5000, durationS: 1500 })],
      );
      expect(hits.find((h) => h.kind === "best_pace")).toMatchObject({
        value: 300,
        previous: 0,
      });
    });

    it("does not confuse a lifting session for a run", () => {
      expect(kinds(recordsFor(history, [set({ weightKg: 105, reps: 5 })])))
        .not.toContain("best_pace");
    });
  });
});

describe("recordsAfterDelete", () => {
  const day = (date: string, weightKg: number): LoggedEntry => ({ ...entry([{ weightKg }]), date });
  const heaviest = (...values: number[]) => values.map((value) => ({ kind: "max_weight" as const, value }));

  it("drops what nothing left reached, and puts back the best it was hiding", () => {
    // 200 kg was a slip of the finger, and hid the 80 that came after it.
    expect(recordsAfterDelete([day("2026-08-01", 70), day("2026-08-09", 80), day("2026-08-12", 75)], heaviest(70, 200)))
      .toEqual({ stale: heaviest(200), restore: [{ kind: "max_weight", value: 80, date: "2026-08-09" }] });
  });

  it("drops an older record without touching the one that beat it", () => {
    expect(recordsAfterDelete([day("2026-08-01", 70), day("2026-08-12", 100)], heaviest(70, 90, 100))).toEqual({ stale: heaviest(90), restore: [] });
  });

  it("leaves nothing behind when it was the only session", () => {
    expect(recordsAfterDelete([], heaviest(70))).toEqual({ stale: heaviest(70), restore: [] });
  });

  it("knows a rounded estimate is still the same one", () => {
    const only = day("2026-08-01", 70);
    const rows = recordsFor([], only.sets).map(({ kind, value }) => ({ kind, value: Number(value.toFixed(3)) }));
    expect(recordsAfterDelete([only], rows)).toEqual({ stale: [], restore: [] });
  });

  it("knows a faster pace is the smaller number", () => {
    const run = (date: string, durationS: number): LoggedEntry => ({ ...entry([{ weightKg: null, reps: null, distanceM: 1000, durationS }]), date });
    expect(recordsAfterDelete([run("2026-08-01", 300), run("2026-08-02", 280)], [{ kind: "best_pace", value: 300 }, { kind: "best_pace", value: 100 }]).restore)
      .toEqual([{ kind: "best_pace", value: 280, date: "2026-08-02" }]);
  });
});

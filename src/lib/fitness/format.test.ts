import { describe, expect, it } from "vitest";
import {
  formatDistance,
  formatDuration,
  formatKg,
  formatNumber,
  formatRecord,
  formatSet,
  formatWorkoutDate,
} from "./format";

const emptySet = {
  reps: null,
  weightKg: null,
  durationS: null,
  distanceM: null,
};

describe("fitness number formatting", () => {
  it("rounds to one decimal and uses Indian digit grouping", () => {
    expect(formatKg(80)).toBe("80 kg");
    expect(formatKg(82.54)).toBe("82.5 kg");
    expect(formatKg(1_234_567)).toBe("12,34,567 kg");
    expect(formatNumber(1.26)).toBe("1.3");
    expect(formatNumber(-12.34)).toBe("-12.3");
    expect(formatNumber(0)).toBe("0");
  });

  it("formats durations at minute and hour boundaries", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(59.4)).toBe("59s");
    expect(formatDuration(60)).toBe("1:00");
    expect(formatDuration(90)).toBe("1:30");
    expect(formatDuration(3599.6)).toBe("1:00:00");
    expect(formatDuration(3661)).toBe("1:01:01");
    expect(formatDuration(-1)).toBe("-1s");
  });

  it("switches from rounded metres to fixed-precision kilometres", () => {
    expect(formatDistance(800.4)).toBe("800 m");
    expect(formatDistance(999.6)).toBe("1000 m");
    expect(formatDistance(1000)).toBe("1.00 km");
    expect(formatDistance(5000)).toBe("5.00 km");
    expect(formatDistance(-12.6)).toBe("-13 m");
  });
});

describe("formatWorkoutDate", () => {
  const today = "2026-12-23";

  it("names today, yesterday, and the previous six days", () => {
    expect(formatWorkoutDate(today, today)).toBe("Today");
    expect(formatWorkoutDate("2026-12-22", today)).toBe("Yesterday");
    expect(formatWorkoutDate("2026-12-21", today)).toBe("Monday");
    expect(formatWorkoutDate("2026-12-17", today)).toBe("Thursday");
  });

  it("uses a short date after six days and adds another year", () => {
    expect(formatWorkoutDate("2026-12-16", today)).toBe("16 Dec");
    expect(formatWorkoutDate("2026-01-02", today)).toBe("2 Jan");
    expect(formatWorkoutDate("2025-12-31", today)).toBe("31 Dec 2025");
    expect(formatWorkoutDate("2026-12-24", today)).toBe("24 Dec");
  });

  it("rejects impossible dates instead of formatting them", () => {
    expect(() => formatWorkoutDate("2026-02-30", "2026-03-01")).toThrow(RangeError);
  });
});

describe("formatSet", () => {
  it("formats weighted, bodyweight, and per-side rep sets", () => {
    expect(formatSet({ ...emptySet, reps: 8, weightKg: 80 }, "reps")).toBe("80 kg × 8");
    expect(formatSet({ ...emptySet, reps: 8 }, "reps")).toBe("8 reps");
    expect(formatSet({ ...emptySet, reps: 8, weightKg: 20 }, "reps", true)).toBe(
      "20 kg × 8 (4 per side)",
    );
    expect(formatSet(emptySet, "reps")).toBe("—");
  });

  it("formats timed sets with optional weight", () => {
    expect(formatSet({ ...emptySet, durationS: 90, weightKg: 20 }, "time")).toBe(
      "20 kg · 1:30",
    );
    expect(formatSet({ ...emptySet, durationS: 45 }, "time")).toBe("45s");
    expect(formatSet({ ...emptySet, weightKg: 20 }, "time")).toBe("20 kg · —");
    expect(formatSet(emptySet, "time")).toBe("—");
  });

  it("joins cardio measurements and treats zero or missing values as empty", () => {
    expect(formatSet({ ...emptySet, distanceM: 5000, durationS: 315 }, "cardio")).toBe(
      "5.00 km · 5:15",
    );
    expect(formatSet({ ...emptySet, distanceM: 800 }, "cardio")).toBe("800 m");
    expect(formatSet({ ...emptySet, durationS: 45 }, "cardio")).toBe("45s");
    expect(formatSet({ ...emptySet, distanceM: 0, durationS: 0 }, "cardio")).toBe("—");
  });
});

describe("formatRecord", () => {
  it("uses the unit belonging to each record kind", () => {
    expect(formatRecord("max_reps", 8.6)).toBe("9 reps");
    expect(formatRecord("best_pace", 315)).toBe("5:15/km");
    expect(formatRecord("max_weight", 82.5)).toBe("82.5 kg");
    expect(formatRecord("max_volume", 12_500)).toBe("12,500 kg");
    expect(formatRecord("unknown", 10)).toBe("10 kg");
  });
});

/**
 * format.ts — how fitness numbers read on screen.
 *
 * Kept out of the components so the same string appears wherever a value does,
 * and so "80 kg" never becomes "80.000 kg" in one place and "80" in another.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import { diffDays, weekdayName, type DateString } from "@/lib/dates";
import { perSideReps, type SetMode } from "./sets";

/** 80 → "80 kg", 82.5 → "82.5 kg", 12500 → "12,500 kg". */
export function formatKg(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg`;
}

/** Bare number, no unit — for a column that already has a header. */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

/** 45 → "45s", 90 → "1:30", 3600 → "1:00:00". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0
    ? `${h}:${mm}:${String(s).padStart(2, "0")}`
    : `${mm}:${String(s).padStart(2, "0")}`;
}

/** 5000 → "5.00 km", 800 → "800 m". */
export function formatDistance(metres: number): string {
  return metres >= 1000
    ? `${(metres / 1000).toFixed(2)} km`
    : `${Math.round(metres)} m`;
}

/**
 * A date framed against today, the way the rest of Atlas talks: recent days
 * get a name, older ones get a date. Never a bare ISO string.
 */
export function formatWorkoutDate(date: DateString, today: DateString): string {
  const ago = diffDays(today, date);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago > 1 && ago < 7) {
    // WEEKDAY_NAMES is a lowercase vocabulary other code matches on — it is
    // not display text. Capitalise here rather than changing it underneath
    // everything that reads it.
    const name = weekdayName(date);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  const [year, month, day] = date.split("-").map(Number);
  const monthName = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ][month - 1];
  const thisYear = Number(today.slice(0, 4));
  return year === thisYear
    ? `${day} ${monthName}`
    : `${day} ${monthName} ${year}`;
}

export const PR_LABEL: Record<string, string> = {
  "1rm": "est. 1RM",
  max_weight: "heaviest",
  max_reps: "most reps",
  max_volume: "most volume",
  best_pace: "best pace",
};

/**
 * One logged set as a line: "80 kg × 8", "8 (4 per side)", "1:30", "5.00 km".
 *
 * Per-side work shows the split rather than the total alone, because "16" on a
 * lunge is the one number nobody thinks in.
 */
export function formatSet(
  set: {
    reps: number | null;
    weightKg: number | null;
    durationS: number | null;
    distanceM: number | null;
  },
  mode: SetMode,
  perSide = false,
): string {
  if (mode === "cardio") {
    const parts = [
      set.distanceM ? formatDistance(set.distanceM) : null,
      set.durationS ? formatDuration(set.durationS) : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : "—";
  }

  if (mode === "time") {
    const held = set.durationS ? formatDuration(set.durationS) : "—";
    return set.weightKg ? `${formatKg(set.weightKg)} · ${held}` : held;
  }

  if (set.reps == null) return "—";
  const reps = perSide
    ? `${set.reps} (${formatNumber(perSideReps(set.reps))} per side)`
    : String(set.reps);
  return set.weightKg ? `${formatKg(set.weightKg)} × ${reps}` : `${reps} reps`;
}

/**
 * A personal record in its own unit.
 *
 * `best_pace` is the trap: it is stored as SECONDS PER KILOMETRE, so running
 * it through `formatKg` renders a 5:15/km run as "315 kg". Reps are a bare
 * count. Everything else really is a weight.
 */
export function formatRecord(kind: string, value: number): string {
  if (kind === "max_reps") return `${Math.round(value)} reps`;
  if (kind === "best_pace") return `${formatDuration(value)}/km`;
  return formatKg(value);
}

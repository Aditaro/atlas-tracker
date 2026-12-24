/**
 * Habitica-style XP and levels.
 *
 * Total XP is *always* derived by summing the append-only `xp_events` ledger —
 * never stored — so it can be recomputed at any time and can't drift when a day
 * is backfilled or an entry deleted.
 *
 * Curve (from the plan): level = floor(sqrt(totalXp / 50)) + 1
 * which inverts to:      xpForLevel(n) = 50 * (n - 1)^2
 *
 * `Math.floor(Math.sqrt(x / 50)) + 1` is right for every value the app will
 * realistically see, but only because sqrt happens to be correctly rounded on
 * these inputs — it is not a property worth betting the whole progression on.
 * Each function here takes the float result as an *estimate* and then settles
 * it with integer comparisons, so the boundaries are exact by construction.
 */

/** XP required, in total, to have reached `level`. Level 1 starts at 0. */
export const XP_PER_LEVEL_FACTOR = 50;

export type XpEvent = {
  amount: number;
  sourceType?: string;
  sourceId?: string;
  reason?: string;
  createdAt?: string | Date;
};

export type LevelProgress = {
  level: number;
  totalXp: number;
  /** Total XP at which the current level began. */
  levelStartXp: number;
  /** Total XP at which the next level begins. */
  nextLevelXp: number;
  /** XP earned since the current level began. */
  xpIntoLevel: number;
  /** XP still needed for the next level. */
  xpToNextLevel: number;
  /** Size of the current level's band. */
  levelSpan: number;
  /** 0..1, inclusive of 0, exclusive of 1 except at exactly a level boundary. */
  pct: number;
};

/** Total XP needed to reach `level`. `xpForLevel(1) === 0`. */
export function xpForLevel(level: number): number {
  if (!Number.isFinite(level)) throw new RangeError(`level must be finite, got ${level}`);
  const n = Math.max(1, Math.floor(level));
  return XP_PER_LEVEL_FACTOR * (n - 1) * (n - 1);
}

/**
 * Level for a total XP amount. Negative totals clamp to level 1.
 *
 * The float estimate is settled by integer comparison, so
 * `levelForXp(xpForLevel(n)) === n` holds by construction rather than by
 * relying on how `Math.sqrt` rounds.
 */
export function levelForXp(totalXp: number): number {
  if (!Number.isFinite(totalXp)) throw new RangeError(`totalXp must be finite, got ${totalXp}`);
  if (totalXp < XP_PER_LEVEL_FACTOR) return 1;
  let n = Math.floor(Math.sqrt(totalXp / XP_PER_LEVEL_FACTOR));
  // Correct for floating-point error in either direction.
  while (n > 0 && XP_PER_LEVEL_FACTOR * n * n > totalXp) n--;
  while (XP_PER_LEVEL_FACTOR * (n + 1) * (n + 1) <= totalXp) n++;
  return n + 1;
}

/** Where the user sits inside their current level. */
export function progressToNextLevel(totalXp: number): LevelProgress {
  const xp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  const level = levelForXp(xp);
  const levelStartXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const levelSpan = nextLevelXp - levelStartXp;
  const xpIntoLevel = xp - levelStartXp;
  const pct = levelSpan === 0 ? 0 : clamp01(xpIntoLevel / levelSpan);
  return {
    level,
    totalXp: xp,
    levelStartXp,
    nextLevelXp,
    xpIntoLevel,
    xpToNextLevel: nextLevelXp - xp,
    levelSpan,
    pct,
  };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Sum of the ledger. Non-finite amounts are ignored rather than poisoning the total. */
export function totalXpFromEvents(events: readonly XpEvent[]): number {
  let total = 0;
  for (const event of events) {
    if (typeof event?.amount !== "number" || !Number.isFinite(event.amount)) continue;
    total += event.amount;
  }
  // The ledger is integral by construction; guard against a caller's stray float.
  return Math.round(total);
}

/** Levels crossed between two ledger totals — drives the level-up celebration. */
export function levelsGained(previousTotalXp: number, newTotalXp: number): number {
  return Math.max(0, levelForXp(newTotalXp) - levelForXp(previousTotalXp));
}

// ---------------------------------------------------------------------------
// Awards
// ---------------------------------------------------------------------------

/** Actions that mint XP, per the plan's gamification section. */
export type XpActionKind =
  | "habit_check"
  | "task_complete"
  | "workout_logged"
  | "challenge_day"
  | "perfect_day"
  | "goal_milestone"
  | "goal_complete"
  | "note_created"
  | "metric_logged";

/** Habitica's difficulty ladder. */
export type Difficulty = "trivial" | "easy" | "medium" | "hard";

const BASE_XP: Record<XpActionKind, number> = {
  habit_check: 10,
  task_complete: 8,
  workout_logged: 25,
  challenge_day: 20,
  perfect_day: 15,
  goal_milestone: 40,
  goal_complete: 100,
  note_created: 5,
  metric_logged: 3,
};

const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = {
  trivial: 0.25,
  easy: 1,
  medium: 1.5,
  hard: 2,
};

export function isXpActionKind(value: unknown): value is XpActionKind {
  return typeof value === "string" && value in BASE_XP;
}

/**
 * XP for one action. Always a positive integer, so the ledger stays integral
 * and `totalXpFromEvents` never accumulates float error.
 */
export function xpForAction(kind: XpActionKind, difficulty: Difficulty = "easy"): number {
  const base = BASE_XP[kind];
  if (base === undefined) throw new RangeError(`Unknown XP action kind: ${String(kind)}`);
  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  if (multiplier === undefined) throw new RangeError(`Unknown difficulty: ${String(difficulty)}`);
  return Math.max(1, Math.round(base * multiplier));
}

/**
 * What a day of a habit is worth. Part done earns part, so 8,000 of 10,000 steps still counts for something.
 * Finishing one you had let slip earns half as much again: that is the harder one to do.
 */
export function habitXp(difficulty: Difficulty, value: number, target: number, comeback = false): number {
  const full = xpForAction("habit_check", difficulty);
  if (value >= target) return comeback ? Math.round(full * 1.5) : full;
  return Math.max(0, Math.floor((full * value) / target));
}

/** Build a ledger entry for an action. IDs are assigned by the caller. */
export function xpEventForAction(
  kind: XpActionKind,
  difficulty: Difficulty = "easy",
  source?: { sourceType?: string; sourceId?: string; reason?: string },
): XpEvent {
  return { amount: xpForAction(kind, difficulty), ...source };
}

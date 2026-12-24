/**
 * progression.ts — what weight to put on the bar next, and why.
 *
 * Everything here is a PURE FUNCTION OF THE HISTORY. Nothing writes back into
 * a finished workout: the log is what happened, and the next prescription is
 * derived from it every time it is needed. That means changing a policy — or
 * fixing a mistyped set — immediately produces the right next target, with no
 * stored counters to drift out of sync.
 *
 * Every result carries a `why`. A suggestion you cannot audit is one you stop
 * trusting, and "add 2.5 kg" with no reason attached is indistinguishable from
 * a bug.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import {
  repStep,
  sessionsFor,
  stallCount,
  type LoggedEntry,
  type ProgressionPolicy,
  type SessionTarget,
  type SetMode,
} from "./sets";

/* ------------------------------------------------------------- policies */

export const POLICIES: ProgressionPolicy[] = [
  "off",
  "linear",
  "greyskull",
  "double",
  "time",
];

/** Which policies can sensibly drive which logging mode. */
export const POLICIES_FOR: Record<SetMode, ProgressionPolicy[]> = {
  reps: ["off", "linear", "greyskull", "double"],
  time: ["off", "time"],
  // Pace and distance are goals, not a load to add to. Nothing to automate.
  cardio: ["off"],
};

export const POLICY_NAME: Record<ProgressionPolicy, string> = {
  off: "No automatic progression",
  linear: "Linear progression",
  greyskull: "Greyskull LP",
  double: "Double progression",
  time: "Add time",
};

export const POLICY_DESC: Record<ProgressionPolicy, string> = {
  off: "Targets stay where you set them.",
  linear:
    "Hit every rep in every set and the weight goes up. Repeated misses trigger a deload.",
  greyskull:
    "Two straight sets plus a final set taken to failure. Beat the target on that set and the weight goes up — double if you double the reps. One failure resets 10%.",
  double:
    "Work up through a rep range at the same weight. Reach the top of the range in every set and the weight goes up, reps back to the bottom.",
  time: "Hold every set for the full duration and the target goes up.",
};

/**
 * Sessions of repeated misses before a deload. Greyskull resets on the first
 * failure by design; linear gives you two more cracks at it first.
 */
export const DELOAD_AFTER: Record<ProgressionPolicy, number> = {
  off: Number.POSITIVE_INFINITY,
  linear: 3,
  greyskull: 1,
  double: 3,
  time: 3,
};

const DELOAD_FACTOR = 0.9;

/** Body parts where a 5 kg jump is normal rather than brutal. */
const HEAVY_BODY_PARTS = new Set(["upper legs", "lower legs", "back"]);

/**
 * Default load step. Lower-body lifts take the bigger jump — that is the
 * lift-specific increment a linear programme lives on. A routine entry
 * overrides it with `incrementKg`.
 */
export function defaultIncrementKg(bodyPart?: string | null): number {
  return bodyPart && HEAVY_BODY_PARTS.has(bodyPart) ? 5 : 2.5;
}

export const DEFAULT_DURATION_INCREMENT_S = 5;

/**
 * Where adding another set of push-ups stops being progress and starts being
 * a way to spend an evening. Past this, the honest advice is load or a harder
 * variation — and that is a decision for a person, not a policy.
 */
export const MAX_BODYWEIGHT_SETS = 6;

/** Entry override, else the routine default, else the mode's own default. */
export function policyFor(
  entryPolicy: ProgressionPolicy | null | undefined,
  routinePolicy: ProgressionPolicy | null | undefined,
  mode: SetMode,
): ProgressionPolicy {
  const allowed = POLICIES_FOR[mode] ?? ["off"];
  const picked = entryPolicy ?? routinePolicy ?? (mode === "reps" ? "linear" : "off");
  return allowed.includes(picked) ? picked : "off";
}

/* -------------------------------------------------------------- rounding */

/**
 * Rounded to the three decimals `weight_kg numeric(8,3)` actually stores.
 * Rounding to one would make a 1.25 kg micro-plate unrepresentable — 101.25
 * would come back 101.3, which is neither loadable nor what was asked for.
 */
const roundKg = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Snap to a loadable multiple of the step.
 *
 * ONLY for the deload path. Adding a step to a logged weight must NOT go
 * through here: a logged weight is loadable by definition but is not
 * necessarily on the increment grid — a machine stack, a dumbbell, a previous
 * deload, an imported history — and snapping after the addition overshoots.
 * 62.5 kg + 5 kg snapped to a 5 kg grid is 70, a 7.5 kg jump printed under a
 * reason line that says "5 kg more". A number you cannot audit is one you stop
 * trusting, and it is then stored in `target_json` and judged against.
 */
function snapToGrid(value: number, step: number): number {
  if (!(step > 0)) return roundKg(value);
  return roundKg(Math.round(value / step) * step);
}

/** Add a step to a weight that is already loadable. Stays loadable. */
const addStep = (weightKg: number, step: number) => roundKg(weightKg + step);

/**
 * Back off by 10%, landing on something you can actually load.
 *
 * Rounding to the nearest step keeps the cut close to the intended 10%, but on
 * small weights the nearest step IS the weight you started from — so a deload
 * that did not actually reduce anything takes one step down instead. Never
 * goes below a single step, because "deload to 0 kg" is not a prescription.
 */
function deloadTo(current: number, step: number): number {
  let next = snapToGrid(current * DELOAD_FACTOR, step);
  if (next >= current) next = snapToGrid(current - step, step);
  return Math.max(step, next);
}

/**
 * The top of the rep range.
 *
 * One reading for both policies. `double` used to take it from `reps` while
 * bodyweight took it from `repsMax`, so setting a rep range changed one and
 * silently left the other — a trap for whoever touched this next.
 */
const rangeTop = (plan: Pick<SessionTarget, "repsMax">): number =>
  plan.repsMax && plan.repsMax > 0 ? plan.repsMax : 0;

/** 2.5 → "2.5", 5 → "5". Trailing zeros read like false precision. */
const fmt = (value: number): string => String(roundKg(value));

/* ------------------------------------------------------------ the result */

export type PrescriptionKind = "off" | "first" | "up" | "hold" | "deload";

export type Prescription = {
  policy: ProgressionPolicy;
  kind: PrescriptionKind;
  /** Fields the policy has no opinion on come back undefined — keep the plan's. */
  weightKg?: number;
  reps?: number;
  durationS?: number;
  sets?: number;
  /** The reason, ready to render. Absent only for `off`. */
  why?: string;
};

/** The routine entry as progression needs to see it. */
export type PrescriptionInput = SessionTarget & {
  /** Catalogue body part — decides the default increment. */
  bodyPart?: string | null;
  /** The routine's default policy, when the entry has none of its own. */
  routinePolicy?: ProgressionPolicy | null;
};

/* ---------------------------------------------------------------- engine */

/**
 * The next prescription for one exercise.
 *
 * `history` is every past session of this exercise in chronological order.
 * It must NOT include the session being planned.
 */
export function nextPrescription(
  history: readonly LoggedEntry[],
  plan: PrescriptionInput,
): Prescription {
  const mode = plan.mode;
  const policy = policyFor(plan.policy, plan.routinePolicy, mode);
  if (policy === "off") return { policy, kind: "off" };

  const increment =
    plan.incrementKg && plan.incrementKg > 0
      ? plan.incrementKg
      : mode === "time"
        ? DEFAULT_DURATION_INCREMENT_S
        : defaultIncrementKg(plan.bodyPart);

  // A session logged in a different mode says nothing about this one — an
  // exercise switched from reps to time starts its timed history fresh.
  const sessions = sessionsFor(history, plan).filter((s) => s.mode === mode);
  if (sessions.length === 0) {
    return {
      policy,
      kind: "first",
      why: "Nothing logged yet — this session sets the baseline.",
    };
  }

  /*
   * Only sessions with a target can move the weight. An entry prescribing
   * sets but no reps — freestyle, or a routine entry with no rep target — is
   * not evidence either way, and treating it as a miss compounds into a
   * deload every third session for someone who never missed anything.
   */
  const judged = sessions.filter((s) => s.judgeable);
  const last = judged[judged.length - 1];
  if (!last) {
    const recent = sessions[sessions.length - 1];
    return {
      policy,
      kind: "hold",
      weightKg: recent.weightKg > 0 ? recent.weightKg : undefined,
      why: "No rep target to judge against, so the weight stays put. Set one to let it move.",
    };
  }

  const stalls = stallCount(judged);
  const deloadAt = DELOAD_AFTER[policy];

  /* ------------------------------------------------------------ timed */

  if (mode === "time") {
    const goal = last.goal || plan.durationS || 0;
    if (last.ok) {
      return {
        policy,
        kind: "up",
        durationS: goal + increment,
        why: `Held every set for the full time — target up by ${fmt(increment)}s.`,
      };
    }
    if (stalls >= deloadAt) {
      const next = deloadTo(goal, DEFAULT_DURATION_INCREMENT_S);
      return {
        policy,
        kind: "deload",
        durationS: next,
        why: `Short ${stalls} sessions in a row — back off to ${fmt(next)}s and build up again.`,
      };
    }
    return {
      policy,
      kind: "hold",
      durationS: goal,
      why: "Last time came up short — same target again.",
    };
  }

  const weightKg = last.weightKg;

  /* ------------------------------------------------------- bodyweight */

  /*
   * Bodyweight work carries no external load, so there is nothing to add or
   * take away — "deload your push-ups to 2.5 kg" is not advice. Progress in
   * reps instead.
   *
   * This runs ahead of the individual policies because it is true for all of
   * them. Note the trigger is the LOGGED weight, not a flag: a dip done with a
   * belt has a load to progress and belongs on the normal policies, and a
   * barbell lift logged at 0 has nothing to add to.
   */
  if (weightKg <= 0) {
    const goal = last.goal || plan.reps || 0;
    if (!last.ok || goal <= 0) {
      return {
        policy,
        kind: "hold",
        weightKg: 0,
        reps: goal || undefined,
        why: "Bodyweight — same target again until every set is clean.",
      };
    }

    // A ceiling turns "+1 rep forever" into a plan. Past the top of the range
    // the reps go back to the bottom and a set is added instead, which is how
    // bodyweight work actually progresses once 30 push-ups stops being a
    // strength stimulus.
    const top = rangeTop(plan);
    if (top > 0 && goal >= top) {
      const sets = Math.max(1, plan.sets || last.count || 1) + 1;
      const bottom = Math.max(1, Math.min(plan.reps || top, top));
      if (sets <= MAX_BODYWEIGHT_SETS) {
        return {
          policy,
          kind: "up",
          weightKg: 0,
          reps: bottom,
          sets,
          why: `${goal} reps in every set — add a set and go back to ${bottom}.`,
        };
      }
      return {
        policy,
        kind: "hold",
        weightKg: 0,
        reps: goal,
        why: `${sets - 1} sets of ${goal} — time to add weight or move to a harder variation.`,
      };
    }

    const next = goal + repStep(plan);
    return {
      policy,
      kind: "up",
      weightKg: 0,
      reps: next,
      why: `Bodyweight — every rep last time, so go for ${next} this time.`,
    };
  }

  /* ----------------------------------------------------------- double */

  if (policy === "double") {
    const top = rangeTop(plan) || plan.reps || last.goal || 10;
    const bottom = Math.min(plan.repsMin ?? Math.max(1, top - 2), top);

    /*
     * Judged against the TOP of the range, not against `last.ok`.
     *
     * `ok` measures the session against the target it was GIVEN, and the hold
     * branch below hands out an intermediate aim ("same weight — go for 9").
     * Clearing 9 out of an 8–10 range would then read as success and advance
     * the load a rung early, without the top of the range ever being reached.
     */
    if (last.enough && last.reps.length > 0 && last.low >= top) {
      return {
        policy,
        kind: "up",
        weightKg: addStep(weightKg, increment),
        reps: bottom,
        why: `Top of the rep range in every set — ${fmt(increment)} kg more, back to ${bottom} reps.`,
      };
    }
    if (stalls >= deloadAt) {
      const next = deloadTo(weightKg, increment);
      return {
        policy,
        kind: "deload",
        weightKg: next,
        reps: bottom,
        why: `Stalled ${stalls} sessions — deload to ${fmt(next)} kg.`,
      };
    }
    const aim = Math.min(top, Math.max(bottom, last.low + repStep(plan)));
    return {
      policy,
      kind: "hold",
      weightKg,
      reps: aim,
      why: `Same weight — aim for ${aim} reps this time.`,
    };
  }

  /* ------------------------------------------------- linear + greyskull */

  if (last.ok) {
    // Greyskull's final set is taken to failure: double the target reps there
    // and you have earned a double jump.
    const doubled =
      policy === "greyskull" && last.goal > 0 && last.amrap >= last.goal * 2;
    const step = doubled ? increment * 2 : increment;
    return {
      policy,
      kind: "up",
      weightKg: addStep(weightKg, step),
      why: doubled
        ? `Last set hit ${last.amrap} reps — twice the target, so take a double jump of ${fmt(step)} kg.`
        : `Every rep last time — ${fmt(step)} kg more.`,
    };
  }

  if (stalls >= deloadAt) {
    const next = deloadTo(weightKg, increment);
    return {
      policy,
      kind: "deload",
      weightKg: next,
      why:
        stalls > 1
          ? `Came up short ${stalls} sessions running — reset to ${fmt(next)} kg and work back up.`
          : `Came up short — reset to ${fmt(next)} kg and work back up.`,
    };
  }

  return {
    policy,
    kind: "hold",
    weightKg,
    why: `Came up short last time — same weight again (${deloadAt - stalls} of ${deloadAt} to go).`,
  };
}

/* ------------------------------------------------------------- applying */

/**
 * Fold a prescription into the target a session will be built from.
 *
 * The result is what gets written to `workout_exercises.target_json`, so the
 * session records what it prescribed rather than what the routine says today.
 */
export function applyPrescription(
  plan: SessionTarget,
  prescription: Prescription,
): SessionTarget {
  if (prescription.kind === "off" || prescription.kind === "first") return plan;
  return {
    ...plan,
    ...(prescription.why ? { why: prescription.why } : {}),
    ...(prescription.weightKg != null ? { weightKg: prescription.weightKg } : {}),
    ...(prescription.reps != null ? { reps: prescription.reps } : {}),
    ...(prescription.durationS != null
      ? { durationS: prescription.durationS }
      : {}),
    ...(prescription.sets != null ? { sets: prescription.sets } : {}),
    policy: prescription.policy,
  };
}

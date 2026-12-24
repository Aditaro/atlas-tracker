-- Goals need an explicit direction: reaching at least a target (for example
-- savings) is fundamentally different from getting at most a target (weight
-- or resting heart rate). It cannot be inferred safely from a linked source.
CREATE TYPE "public"."goal_direction" AS ENUM('increase', 'decrease');--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "direction" "goal_direction" DEFAULT 'increase' NOT NULL;

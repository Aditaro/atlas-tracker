-- A workout can be logged as plain text ("bench 3x8 60kg, felt strong") with free tags.
ALTER TABLE "workouts" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;

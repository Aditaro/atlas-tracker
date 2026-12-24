-- Let a goal follow time spent on a hobby (guitar, a language) without logging it twice.
ALTER TYPE "source_type" ADD VALUE IF NOT EXISTS 'hobby';

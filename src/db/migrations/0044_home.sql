-- What Home shows, in your order. A part with a minus in front is one you took off. See src/lib/home-parts.ts.
ALTER TABLE "user_preferences" ADD COLUMN "home_parts" text[] DEFAULT '{}' NOT NULL;

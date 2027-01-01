-- Comics by where they come from, and novels apart from books.
ALTER TYPE "media_kind" ADD VALUE IF NOT EXISTS 'manhwa';--> statement-breakpoint
ALTER TYPE "media_kind" ADD VALUE IF NOT EXISTS 'manhua';--> statement-breakpoint
ALTER TYPE "media_kind" ADD VALUE IF NOT EXISTS 'light_novel';--> statement-breakpoint
ALTER TYPE "media_kind" ADD VALUE IF NOT EXISTS 'web_novel';

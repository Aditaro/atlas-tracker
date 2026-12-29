import { z } from "zod";
import { isValidDateString, type DateString } from "@/lib/dates";

export const MEDIA_KINDS = ["anime", "movie", "show", "manga", "book", "game", "other"] as const;
export const KIND_LABEL: Record<(typeof MEDIA_KINDS)[number], string> = {
  anime: "Anime", movie: "Films", show: "Shows", manga: "Manga", book: "Books", game: "Games", other: "Other",
};
/** One of them. */
export const KIND_ONE: typeof KIND_LABEL = { anime: "Anime", movie: "Film", show: "Show", manga: "Manga", book: "Book", game: "Game", other: "Other" };
export const MEDIA_STATUSES = ["in_progress", "planned", "completed", "paused", "dropped"] as const;
export const STATUS_LABEL: Record<(typeof MEDIA_STATUSES)[number], string> = {
  planned: "Planned", in_progress: "In progress", completed: "Completed", paused: "Paused", dropped: "Dropped",
};

/** What one step of it is called. Only things with steps have a "one more". */
const STEP: Partial<Record<(typeof MEDIA_KINDS)[number], [short: string, one: string]>> = { anime: ["Ep ", "episode"], show: ["Ep ", "episode"], manga: ["Ch ", "chapter"], book: ["", ""] };
export const hasSteps = (kind: (typeof MEDIA_KINDS)[number]) => kind in STEP;

/** How far along it is, in words: "Ep 5 of 12". Films and games keep whatever you wrote yourself. */
export function progressText({ kind, done, total, progress }: { kind: (typeof MEDIA_KINDS)[number]; done: number; total: number | null; progress: string | null }): string | null {
  const step = STEP[kind];
  if (!step || (!done && !total)) return progress;
  if (!done && step[1]) return `${total} ${step[1]}${total === 1 ? "" : "s"}`;
  return total ? `${step[0]}${done} of ${total}` : `${step[0]}${done}${step[1] ? "" : " so far"}`;
}

const day = z.string().refine(isValidDateString, "Use a real date");
const fields = {
  kind: z.enum(MEDIA_KINDS),
  title: z.string().trim().min(1).max(200),
  status: z.enum(MEDIA_STATUSES),
  progress: z.string().trim().max(60).nullable(),
  done: z.number().int().min(0).max(100_000),
  total: z.number().int().min(1).max(100_000).nullable(),
  startedOn: day.nullable(),
  finishedOn: day.nullable(),
  rating: z.number().int().min(1).max(10).nullable(),
  comment: z.string().trim().max(4000).nullable(),
};
const datesInOrder = (v: { startedOn?: string | null; finishedOn?: string | null }) =>
  !v.startedOn || !v.finishedOn || v.finishedOn >= v.startedOn;

export const mediaInputSchema = z
  .object({ id: z.string().uuid().optional(), ...fields, status: fields.status.default("planned"), progress: fields.progress.default(null), done: fields.done.default(0), total: fields.total.default(null), startedOn: fields.startedOn.default(null), finishedOn: fields.finishedOn.default(null), rating: fields.rating.default(null), comment: fields.comment.default(null) })
  .refine(datesInOrder, { message: "Finished can't be before started", path: ["finishedOn"] });

export type AnilistHit = { anilistId: number; kind: "anime" | "manga"; title: string; format: string | null; year: number | null; total: number | null; cover: string | null };

const anilistEntry = z.object({
  anilistId: z.number().int().positive(), kind: z.enum(["anime", "manga"]), title: fields.title, status: fields.status, done: fields.done, total: fields.total,
  rating: fields.rating, startedOn: fields.startedOn, finishedOn: fields.finishedOn, comment: fields.comment,
}).refine(datesInOrder);
export type AnilistEntry = z.infer<typeof anilistEntry>;
export const anilistImportSchema = z.object({ entries: z.array(anilistEntry).min(1).max(10_000), update: z.boolean().default(false) });

export const mediaPatchSchema = z
  .object(fields).partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to change" })
  .refine(datesInOrder, { message: "Finished can't be before started", path: ["finishedOn"] });

/**
 * Moving to in-progress/completed stamps the date you would otherwise have to
 * type; an explicit date always wins, and nothing is stamped over an existing one.
 */
export function withStatusDates<T extends { status?: string; startedOn?: DateString | null; finishedOn?: DateString | null }>(
  patch: T,
  existing: { status?: string; startedOn: DateString | null; finishedOn: DateString | null },
  today: DateString,
): T {
  const out = { ...patch };
  const changed = existing.status === undefined || patch.status !== existing.status;
  const started = patch.startedOn !== undefined ? patch.startedOn : existing.startedOn;
  if (changed && (patch.status === "in_progress" || patch.status === "completed") && !started) out.startedOn = today;
  const finished = patch.finishedOn !== undefined ? patch.finishedOn : existing.finishedOn;
  if (changed && patch.status === "completed" && !finished) out.finishedOn = today;
  // Stamping must not create finished < started (e.g. a future-dated start). An explicit
  // finishedOn is left alone so the route can reject it instead of saving a different date.
  if (patch.finishedOn === undefined && out.startedOn && out.finishedOn && out.finishedOn < out.startedOn) out.finishedOn = out.startedOn;
  return out;
}

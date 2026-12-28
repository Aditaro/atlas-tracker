import { cn } from "@/lib/cn";
import { addDays, dayOfWeek } from "@/lib/dates";
import { WEEKDAY_LABELS } from "@/lib/habits-shared";
import type { DayCell } from "@/lib/streaks";

/**
 * A missed day is grey, never red. Breaking a streak is information, not a
 * telling-off — the whole tone of the app rests on that, and red here would
 * undo it.
 */
const STATUS: Partial<Record<DayCell["status"], { style: string; label: string }>> = {
  completed: { style: "bg-habits", label: "done" },
  missed: { style: "bg-surface-3", label: "missed" },
  not_scheduled: { style: "bg-surface-2", label: "not due, or a day off" },
  pending: { style: "border border-dashed border-border-strong", label: "still open" },
};

/** Five weeks. Up to here each day is big enough to read; more than that needs the small squares. */
const ROWS_UP_TO = 35;

/** The days you kept it: a week to a row for a few weeks, oldest first, or a week to a column for longer. */
export function Heatmap({ days, className }: { days: DayCell[]; className?: string }) {
  if (days.length === 0) return null;
  const label = `Done on ${days.filter((d) => d.status === "completed").length} of ${days.length} day${days.length === 1 ? "" : "s"}`;
  const first = dayOfWeek(days[0].date);

  if (days.length <= ROWS_UP_TO) {
    return (
      <div role="img" aria-label={label} className={cn("grid grid-cols-7 gap-1 text-center text-xs text-text-muted", className)}>
        {/* The first row starts on the first day, so a new habit never opens with a gap. */}
        {WEEKDAY_LABELS.map((_, i) => <span key={i} className={addDays(days[0].date, i) === days.at(-1)!.date ? "font-semibold text-text" : undefined}>{WEEKDAY_LABELS[(first + i) % 7]}</span>)}
        {days.map((d) => <span key={d.date} title={title(d)} className={cn("h-6 rounded-md", STATUS[d.status]?.style)} />)}
        {/* The rest of a first week, still to come. */}
        {Array.from({ length: Math.max(0, 7 - days.length) }, (_, i) => <span key={i} className="h-6 rounded-md border border-border" />)}
      </div>
    );
  }

  // Pad the first week so every row is one weekday, or the grid misleads.
  const cells: (DayCell | null)[] = [...Array.from({ length: first }, () => null), ...days];
  return (
    // Right to left only so that it opens scrolled to this week.
    <div role="img" aria-label={label} className={cn("overflow-x-auto [direction:rtl]", className)}>
      <div className="mr-auto grid w-max [direction:ltr] grid-flow-col grid-rows-7 gap-[3px]">
        {cells.map((d, i) => <span key={i} title={d ? title(d) : undefined} className={cn("size-[11px] rounded-[2px]", d && STATUS[d.status]?.style)} />)}
      </div>
    </div>
  );
}

const title = (d: DayCell) => `${d.date}, ${d.status.replace("_", " ")}`;

/** Explains only the colours that are on show. */
export function HeatmapLegend({ days }: { days: DayCell[] }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
      {Object.entries(STATUS).filter(([status]) => days.some((d) => d.status === status)).map(([status, { style, label }]) => (
        <span key={status} className="flex items-center gap-1.5"><span className={cn("size-[11px] rounded-[2px]", style)} />{label}</span>
      ))}
    </p>
  );
}

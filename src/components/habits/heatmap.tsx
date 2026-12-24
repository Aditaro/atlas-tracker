import { dayOfWeek } from "@/lib/dates";
import type { DayCell } from "@/lib/streaks";
import { cn } from "@/lib/cn";

/**
 * Week-column heatmap, oldest week on the left.
 *
 * A missed day is grey, never red. Breaking a streak is information, not a
 * telling-off — the whole tone of the app rests on that, and red here would
 * undo it.
 */

const STATUS_STYLE: Record<DayCell["status"], string> = {
  completed: "",
  missed: "bg-surface-3",
  not_scheduled: "bg-surface-2",
  pending: "border border-dashed border-border-strong",
  future: "bg-transparent",
  before_start: "bg-transparent",
};

export function Heatmap({
  days,
  className,
}: {
  days: DayCell[];
  className?: string;
}) {
  if (days.length === 0) return null;

  /*
   * Pad the first week so every column is a real Sun–Sat; otherwise a row
   * stops meaning "this weekday" and the grid misleads.
   *
   * dayOfWeek() is integer calendar maths on the date string. Building a Date
   * here instead would reintroduce exactly the UTC-boundary bug that dates.ts
   * exists to prevent.
   */
  const offset = dayOfWeek(days[0].date);

  const cells: (DayCell | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...days,
  ];

  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <div className={cn("overflow-x-auto", className)}>
      <div className="flex gap-[3px]">
        {weeks.map((week, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {Array.from({ length: 7 }, (_, d) => {
              const cell = week[d];
              if (!cell) {
                return <span key={d} className="size-[11px]" aria-hidden />;
              }
              return (
                <span
                  key={cell.date}
                  title={`${cell.date} — ${cell.status.replace("_", " ")}`}
                  className={cn(
                    "size-[11px] rounded-[2px]",
                    STATUS_STYLE[cell.status],
                  )}
                  style={
                    cell.status === "completed"
                      ? { background: "var(--f-habits)" }
                      : undefined
                  }
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function HeatmapLegend() {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
      <span className="flex items-center gap-1.5">
        <span
          className="size-[11px] rounded-[2px]"
          style={{ background: "var(--f-habits)" }}
        />
        done
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-[11px] rounded-[2px] bg-surface-3" />
        missed
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-[11px] rounded-[2px] bg-surface-2" />
        not due, or a day off
      </span>
    </p>
  );
}

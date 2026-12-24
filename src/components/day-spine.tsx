"use client";

import { useState } from "react";
import { FAMILIES, FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import type { SpineDay } from "@/lib/spine";
import { cn } from "@/lib/cn";
import { LOCALE } from "@/lib/dates";

/**
 * The Spine — one labelled row per family, thirty days across.
 *
 * Each row is a rhythm: read down the left edge and you can see instantly
 * which part of your life you've been neglecting.
 *
 * Rows are families rather than modules for two reasons. An aggregated row is
 * a better signal — "Mind" answers "did I do anything for my mind today",
 * which "Notes: empty" never did. And there are six validated hues against a
 * module list that keeps growing, so per-module rows were never going to fit.
 *
 * Rows also settle identity: every row carries its own name, so nothing
 * depends on telling two hues apart.
 */

const CELL_MIN_OPACITY = 0.45;

export function DaySpine({
  days,
  today,
  className,
}: {
  days: SpineDay[];
  today: string;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);

  // Each family is scaled against its own busiest day. Putting Money (several
  // transactions most days) and Life (a few events a month) on one shared
  // scale would flatten every row but one.
  const peak = new Map<FamilyKey, number>();
  for (const day of days) {
    for (const segment of day.segments) {
      peak.set(
        segment.family,
        Math.max(peak.get(segment.family) ?? 0, segment.value),
      );
    }
  }

  const first = days[0]?.date;
  const activeDay = active ? days.find((d) => d.date === active) : null;

  const describe = (day: SpineDay | undefined) =>
    day ? `${formatDay(day.date)} · ${day.segments.length === 0 ? "nothing logged" : day.segments.map((s) => s.label).join(", ")}` : "";

  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const row = e.currentTarget.querySelector("[data-days]")?.getBoundingClientRect();
    if (!row || e.clientX < row.left) return;
    setActive(days[Math.min(days.length - 1, Math.floor(((e.clientX - row.left) / row.width) * days.length))]?.date ?? null);
  }

  return (
    <div className={cn("select-none", className)}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-sm text-text-secondary">
          Last {days.length} days
        </p>
        <p className="truncate text-xs text-text-muted">
          {activeDay
            ? describe(activeDay)
            : "Touch a day to see it"}
        </p>
      </div>

      <div
        className="touch-pan-y space-y-1 rounded-lg"
        // Touch or drag along it, or use the arrow keys, to read any day.
        onPointerDown={pick}
        onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) pick(e); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}
        role="slider"
        tabIndex={0}
        aria-label={`Activity over the last ${days.length} days`}
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={(active ? days.findIndex((d) => d.date === active) : days.length - 1) + 1}
        aria-valuetext={describe(activeDay ?? days[days.length - 1])}
        onKeyDown={(e) => {
          const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          const at = active ? days.findIndex((d) => d.date === active) : days.length - 1;
          setActive(days[Math.max(0, Math.min(days.length - 1, at + step))]?.date ?? null);
        }}
      >
        {FAMILY_ORDER.map((key) => {
          const family = FAMILIES[key];
          const max = peak.get(key) ?? 0;

          return (
            <div key={key} className="flex items-center gap-2">
              <span className="flex w-[3.75rem] shrink-0 items-center gap-1.5 text-xs text-text-secondary">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-[2px]"
                  style={{ background: `var(--f-${key})` }}
                />
                <span className="truncate">{family.label}</span>
              </span>

              <div data-days className="flex min-w-0 flex-1 gap-[2px]">
                {days.map((day) => {
                  const segment = day.segments.find((s) => s.family === key);
                  const isToday = day.date === today;
                  const intensity = segment && max > 0 ? segment.value / max : 0;

                  return (
                    <span
                      key={day.date}
                      title={`${formatDay(day.date)} — ${
                        segment
                          ? segment.label
                          : `no ${family.label.toLowerCase()}`
                      }`}
                      className={cn(
                        "h-3.5 min-w-0 flex-1 rounded-[2px]",
                        isToday && "ring-1 ring-accent/70",
                        day.date === active && "ring-2 ring-text",
                      )}
                      style={
                        segment
                          ? {
                              background: `var(--f-${key})`,
                              opacity:
                                CELL_MIN_OPACITY +
                                intensity * (1 - CELL_MIN_OPACITY),
                            }
                          : { background: "var(--surface-3)" }
                      }
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-1.5 flex items-center justify-between pl-[4.25rem] text-xs text-text-muted">
        <span>{first ? formatDay(first) : ""}</span>
        <span>today</span>
      </div>
    </div>
  );
}

function formatDay(date: string) {
  // Parsed as parts, never `new Date(string)` — that shifts the day across UTC.
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, {
    day: "numeric",
    month: "short",
  });
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  EVENT_KINDS,
  EVENT_KIND_HINTS,
  EVENT_KIND_LABELS,
  type EventKind,
} from "@/lib/calendar/shared";
import { newId } from "@/lib/ids";

/**
 * One form for adding and editing an event.
 *
 * All-day is the default, because most of what you put on a personal calendar
 * is a day rather than an hour — a trip, a birthday, a deadline. The times
 * appear only when you say it happens at one.
 */

export type EventFormValues = {
  id?: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  kind: EventKind;
  location: string;
  withWhom: string;
  rating: number | null;
};

export function EventForm({
  today,
  initial,
}: {
  today: string;
  initial?: Partial<EventFormValues>;
}) {
  const router = useRouter();
  const editing = Boolean(initial?.id);

  const [values, setValues] = useState<EventFormValues>({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    date: initial?.date ?? today,
    startTime: initial?.startTime ?? "",
    endTime: initial?.endTime ?? "",
    kind: initial?.kind ?? "event",
    location: initial?.location ?? "",
    withWhom: initial?.withWhom ?? "",
    rating: initial?.rating ?? null,
  });
  const [timed, setTimed] = useState(Boolean(initial?.startTime));
  const [id] = useState(() => initial?.id ?? newId());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof EventFormValues>(
    key: K,
    value: EventFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const endsBeforeStart =
    timed &&
    values.startTime !== "" &&
    values.endTime !== "" &&
    values.endTime <= values.startTime;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (endsBeforeStart) {
      setError("That ends before it starts");
      return;
    }

    setPending(true);
    setError(null);

    const response = await fetch(
      editing ? `/api/events/${id}` : "/api/events",
      {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id,
          title: values.title,
          description: values.description.trim() || null,
          date: values.date,
          // Turning the toggle off must clear the times, not leave the last
          // ones you typed sitting in the body.
          startTime: timed && values.startTime ? values.startTime : null,
          endTime: timed && values.endTime ? values.endTime : null,
          kind: values.kind,
          location: values.location.trim() || null,
          withWhom: values.withWhom.trim() || null,
          rating: values.rating,
        }),
      },
    ).catch(() => null);

    if (response?.ok) {
      router.push(`/calendar?month=${values.date.slice(0, 7)}`);
      router.refresh();
      return;
    }

    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <Card className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">What</span>
          <input
            autoFocus={!editing}
            required
            value={values.title}
            onChange={(event) => set("title", event.target.value)}
            placeholder="Trip to Goa"
            className={INPUT}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">When</span>
          <input
            type="date"
            required
            value={values.date}
            onChange={(event) => set("date", event.target.value)}
            data-numeric
            className={INPUT}
          />
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={timed}
            onChange={(event) => setTimed(event.target.checked)}
            className="size-4 accent-[var(--f-life)]"
          />
          It happens at a particular time
        </label>

        {timed ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">
                Starts
              </span>
              <input
                type="time"
                value={values.startTime}
                onChange={(event) => set("startTime", event.target.value)}
                data-numeric
                className={INPUT}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">
                Ends <span className="text-text-muted">optional</span>
              </span>
              <input
                type="time"
                value={values.endTime}
                onChange={(event) => set("endTime", event.target.value)}
                data-numeric
                className={INPUT}
              />
            </label>
            {endsBeforeStart ? (
              <p role="alert" className="col-span-2 text-xs text-warn">
                That ends before it starts.
              </p>
            ) : null}
          </div>
        ) : null}

        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">Kind</legend>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={values.kind === kind}
                onClick={() => set("kind", kind)}
                className={
                  values.kind === kind
                    ? "h-9 rounded-lg border border-border-strong bg-surface-3 px-3 text-sm font-medium"
                    : "h-9 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text-secondary hover:text-text"
                }
              >
                {EVENT_KIND_LABELS[kind]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-text-muted">
            {EVENT_KIND_HINTS[values.kind]}
          </p>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            Where <span className="text-text-muted">optional</span>
          </span>
          <input
            value={values.location}
            onChange={(event) => set("location", event.target.value)}
            className={INPUT}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            With <span className="text-text-muted">optional</span>
          </span>
          <input
            value={values.withWhom}
            onChange={(event) => set("withWhom", event.target.value)}
            maxLength={200}
            placeholder="Names, as plain text"
            className={INPUT}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            How it went <span className="text-text-muted">optional, 1–5</span>
          </span>
          <select
            value={values.rating ?? ""}
            onChange={(event) => set("rating", event.target.value ? Number(event.target.value) : null)}
            className={INPUT}
          >
            <option value="">Not rated</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            Notes <span className="text-text-muted">optional</span>
          </span>
          <textarea
            rows={3}
            value={values.description}
            onChange={(event) => set("description", event.target.value)}
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
        </label>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={pending || endsBeforeStart}
        >
          {pending ? "Saving…" : editing ? "Save changes" : "Add to the calendar"}
        </Button>
        <Button type="button" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const INPUT =
  "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none";

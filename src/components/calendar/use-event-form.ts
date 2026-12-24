"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EventFormValues } from "@/components/calendar/event-form";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";

export function useEventForm(today: string, initial?: Partial<EventFormValues>) {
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (endsBeforeStart) {
      setError("That ends before it starts");
      return;
    }

    setPending(true);
    setError(null);

    const response = await jsonRequest(editing ? `/api/events/${id}` : "/api/events", editing ? "PATCH" : "POST", {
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
    });

    if (response.ok) {
      router.push(`/calendar?month=${values.date.slice(0, 7)}`);
      router.refresh();
      return;
    }

    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, set, timed, setTimed, endsBeforeStart, error, pending, submit, cancel: () => router.back() };
}

"use client";

import { useRef, useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { parseMetricCSV, type MetricParse } from "@/lib/metrics-shared";

export type Direction = "up" | "down";

const TAKEN = "You already track something with that name.";

export function useNewSeries() {
  const { act, error, pending } = useAct();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [direction, setDirection] = useState<Direction>("up");
  // One id per attempt: a retry after a dropped connection sends the same id, so the server can't store it twice.
  const draftId = useRef(newId());
  const create = (body: { name: string; unit: string; direction: Direction }) =>
    void act("/api/metrics", "POST", { id: draftId.current, ...body }, () => {
      draftId.current = newId();
      setName(""); setUnit(""); setDirection("up");
    }, TAKEN);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    create({ name, unit, direction });
  }
  return { name, setName, unit, setUnit, direction, setDirection, create, submit, error, pending };
}

export function useAddReading(seriesId: string, today: string) {
  const { act, error, pending } = useAct();
  const [date, setDate] = useState(today);
  const [value, setValue] = useState("");
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (valid) void act(`/api/metrics/${seriesId}/points`, "POST", { points: [{ date, value: n }] }, () => setValue(""));
  }
  return { date, setDate, value, setValue, submit, error, pending };
}

export function useCsvImport(seriesId: string) {
  const { act, error, pending } = useAct();
  const [csv, setCsv] = useState<{ name: string; parse: MetricParse } | null>(null);
  const [tooBig, setTooBig] = useState<string | null>(null);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    // The phone lets you pick any file. A film would run the page out of memory.
    if (f.size > 24_000_000) return setTooBig(`${f.name} is too big to be a list of readings.`);
    setTooBig(null);
    setCsv({ name: f.name, parse: parseMetricCSV(await f.text()) });
  }
  function send() {
    if (csv) void act(`/api/metrics/${seriesId}/points`, "POST", { points: csv.parse.points.slice(0, 5000) }, () => setCsv(null));
  }
  return { csv, onFile, send, error: tooBig ?? error, pending };
}

export function useEditMeasure(id: string, saved: { name: string; unit: string | null; direction: Direction }) {
  const { act, error, pending } = useAct();
  const [name, setName] = useState(saved.name);
  const [unit, setUnit] = useState(saved.unit ?? "");
  const [direction, setDirection] = useState(saved.direction);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    void act(`/api/metrics/${id}`, "PATCH", { name, unit, direction }, undefined, TAKEN);
  }
  return { name, setName, unit, setUnit, direction, setDirection, submit, error, pending };
}

"use client";

import { useState } from "react";
import { useMeditationTimer } from "@/components/mind/use-meditation-timer";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError as Err, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";
import { shortDate } from "@/lib/dates";
import { newId } from "@/lib/ids";

/* --------------------------------------------------------------- hobbies */
export function AddHobby() {
  const { act, error, pending } = useAct();
  const [name, setName] = useState("");
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act("/api/hobbies", "POST", { id: newId(), name }, () => setName("")); }}>
      <label className="flex-1 text-sm">New hobby<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Guitar, chess, running…" /></label>
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Add"}</Button>
      <Err error={error} />
    </form>
  );
}
export function LogHobbySession({ hobbyId, today }: { hobbyId: string; today: string }) {
  const { act, error, pending } = useAct();
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  return (
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act(`/api/hobbies/${hobbyId}/sessions`, "POST", { id: newId(), date: today, minutes: minutes ? Number(minutes) : null, note: note || null }, () => { setMinutes(""); setNote(""); }); }}>
      <input aria-label="Minutes (optional)" type="number" min={1} max={1440} placeholder="min" className="h-9 w-20 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      <input aria-label="Note (optional)" placeholder="note (optional)" maxLength={1000} className="h-9 min-w-32 flex-1 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" size="sm" variant="primary" disabled={pending}>{pending ? "Saving…" : "Did it today"}</Button>
      <Err error={error} />
    </form>
  );
}
export function ArchiveHobby({ id, archived }: { id: string; archived: boolean }) {
  return <ActButton url={`/api/hobbies/${id}`} method="PATCH" body={{ archived: !archived }}>{archived ? "Restore" : "Archive"}</ActButton>;
}
export function DeleteHobby({ id, name }: { id: string; name: string }) {
  return <ActButton icon="delete" url={`/api/hobbies/${id}`} method="DELETE" ask={`Delete “${name}” and all its sessions?`} aria-label={`Delete ${name}`}>Delete</ActButton>;
}

/* ------------------------------------------------------------ meditation */
/** Countdown with a bell. The end time is a wall-clock instant, so a throttled background tab still finishes on time. */
export function MeditationTimer({ today }: { today: string }) {
  const { minutes, setMinutes, running, left, done, kind, setKind, note, setNote, error, pending, save, begin, stop, discard } = useMeditationTimer(today);
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  return (
    <div className="space-y-3">
      {running ? (
        <>
          <p className="font-display text-5xl font-bold tabular-nums" role="timer" aria-live="off">{mm}:{ss}</p>
          <Button type="button" onClick={stop}>Stop without saving</Button>
        </>
      ) : done !== null ? (
        <form className="space-y-2" onSubmit={save}>
          <p className="text-sm">Sat for {done} minute{done > 1 ? "s" : ""}. Save it?</p>
          <label className="block text-sm">Type<input className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)} maxLength={60} placeholder="Breath, body scan, mantra…" /></label>
          <label className="block text-sm">What you sat with<textarea className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></label>
          <div className="flex gap-2"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" disabled={pending} onClick={discard}>Discard</Button></div>
        </form>
      ) : (
        <div className="flex items-end gap-2">
          <label className="text-sm">Minutes<input type="number" min={1} max={240} className={INPUT} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
          <Button type="button" variant="primary" onClick={begin}>Begin</Button>
        </div>
      )}
      <Err error={error} />
    </div>
  );
}
export function DeleteMeditation({ id, minutes, date, note }: { id: string; minutes: number; date: string; note: string | null }) {
  const name = `${minutes} min on ${shortDate(date)}`;
  return <ActButton icon="delete" url={`/api/meditation/${id}`} method="DELETE" ask={`Delete “${name}”?`} preview={note} aria-label={`Delete ${name}`}>Delete</ActButton>;
}

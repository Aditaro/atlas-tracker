"use client";

import { useEffect, useRef, useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError as Err, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { newId } from "@/lib/ids";
import { IDEA_STATUSES } from "@/lib/mind-shared";

/* ----------------------------------------------------------------- ideas */
export function AddIdea() {
  const { act, error } = useAct();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void act("/api/ideas", "POST", { id: newId(), title, body: body || null }, () => { setTitle(""); setBody(""); }); }}>
      <label className="block text-sm">Idea<input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} /></label>
      <label className="block text-sm">Notes (optional)<textarea className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} /></label>
      <Err error={error} />
      <Button type="submit" variant="primary" size="sm">Capture</Button>
    </form>
  );
}
export function IdeaItem({ idea }: { idea: { id: string; title: string; body: string | null; status: string } }) {
  const { act, error, pending } = useAct();
  return (
    <li className="px-4 py-3">
      <p className="text-sm font-medium">{idea.title}</p>
      {idea.body ? <p className="mt-1 text-sm whitespace-pre-wrap text-text-secondary">{idea.body}</p> : null}
      <div className="mt-2 flex items-center gap-2">
        <select aria-label={`Status of ${idea.title}`} disabled={pending} className="h-11 rounded-lg border border-border bg-surface-2 px-2 text-sm capitalize" value={idea.status} onChange={(e) => void act(`/api/ideas/${idea.id}`, "PATCH", { status: e.target.value })}>
          {IDEA_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <ActButton url={`/api/ideas/${idea.id}`} method="DELETE" ask="Delete this idea?" aria-label={`Delete ${idea.title}`}>Delete</ActButton>
      </div>
      <Err error={error} />
    </li>
  );
}

/* --------------------------------------------------------------- hobbies */
export function AddHobby() {
  const { act, error } = useAct();
  const [name, setName] = useState("");
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act("/api/hobbies", "POST", { id: newId(), name }, () => setName("")); }}>
      <label className="flex-1 text-sm">New hobby<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Guitar, chess, running…" /></label>
      <Button type="submit" variant="primary">Add</Button>
      <Err error={error} />
    </form>
  );
}
export function LogHobbySession({ hobbyId, today }: { hobbyId: string; today: string }) {
  const { act, error } = useAct();
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  return (
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act(`/api/hobbies/${hobbyId}/sessions`, "POST", { id: newId(), date: today, minutes: minutes ? Number(minutes) : null, note: note || null }, () => { setMinutes(""); setNote(""); }); }}>
      <input aria-label="Minutes (optional)" type="number" min={1} max={1440} placeholder="min" className="h-9 w-20 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      <input aria-label="Note (optional)" placeholder="note (optional)" maxLength={1000} className="h-9 min-w-32 flex-1 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" size="sm" variant="primary">Did it today</Button>
      <Err error={error} />
    </form>
  );
}
export function ArchiveHobby({ id, archived }: { id: string; archived: boolean }) {
  return <ActButton url={`/api/hobbies/${id}`} method="PATCH" body={{ archived: !archived }}>{archived ? "Restore" : "Archive"}</ActButton>;
}
export function DeleteHobby({ id, name }: { id: string; name: string }) {
  return <ActButton url={`/api/hobbies/${id}`} method="DELETE" ask="Delete this hobby and all its sessions?" aria-label={`Delete ${name}`}>Delete</ActButton>;
}

/* ------------------------------------------------------------ meditation */
function bell() {
  try {
    const ctx = new AudioContext();
    for (const [i, hz] of [660, 880].entries()) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.6;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o.start(t); o.stop(t + 1.6);
    }
  } catch { /* no audio available: the on-screen message still shows */ }
}

/** Countdown with a bell. The end time is a wall-clock instant, so a throttled background tab still finishes on time. */
export function MeditationTimer({ today }: { today: string }) {
  const { act, error } = useAct();
  const [minutes, setMinutes] = useState(10);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [kind, setKind] = useState("");
  const [note, setNote] = useState("");
  const ran = useRef(0);

  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const remaining = Math.max(0, endsAt - Date.now());
      setLeft(remaining);
      if (remaining === 0) { setEndsAt(null); setDone(ran.current); bell(); }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [endsAt]);

  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  return (
    <div className="space-y-3">
      {endsAt ? (
        <>
          <p className="font-display text-5xl font-bold tabular-nums" role="timer" aria-live="off">{mm}:{ss}</p>
          <Button type="button" onClick={() => setEndsAt(null)}>Stop without saving</Button>
        </>
      ) : done !== null ? (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void act("/api/meditation", "POST", { id: newId(), date: today, minutes: done, kind: kind || null, note: note || null }, () => { setDone(null); setKind(""); setNote(""); }); }}>
          <p className="text-sm">Sat for {done} minute{done > 1 ? "s" : ""}. Save it?</p>
          <label className="block text-sm">Type<input className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)} maxLength={60} placeholder="Breath, body scan, mantra…" /></label>
          <label className="block text-sm">What you sat with<textarea className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></label>
          <div className="flex gap-2"><Button type="submit" variant="primary">Save</Button><Button type="button" variant="ghost" onClick={() => setDone(null)}>Discard</Button></div>
        </form>
      ) : (
        <div className="flex items-end gap-2">
          <label className="text-sm">Minutes<input type="number" min={1} max={240} className={INPUT} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))} /></label>
          <Button type="button" variant="primary" onClick={() => { ran.current = minutes; setEndsAt(Date.now() + minutes * 60000); }}>Begin</Button>
        </div>
      )}
      <Err error={error} />
    </div>
  );
}
export function DeleteMeditation({ id }: { id: string }) {
  return <ActButton url={`/api/meditation/${id}`} method="DELETE" ask="Delete this session?">Delete</ActButton>;
}

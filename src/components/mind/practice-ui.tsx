"use client";

import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { Suggest } from "@/components/ui/suggest";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

export function AddProblem({ today, topics }: { today: string; topics: string[] }) {
  const [f, setF] = useState({ date: today, title: "", difficulty: "", topic: "", url: "", note: "" });
  const { act, error, pending } = useAct();
  const set = (k: keyof typeof f, v: string) => setF((c) => ({ ...c, [k]: v }));
  return (
    <form className="space-y-2" onSubmit={(e) => {
      e.preventDefault();
      void act("/api/practice", "POST", { id: newId(), date: f.date, title: f.title, difficulty: f.difficulty || null, topic: f.topic || null, url: f.url || null, note: f.note || null }, () => setF({ ...f, title: "", url: "", note: "" }));
    }}>
      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2 text-sm">Problem<input className={INPUT} value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={200} placeholder="Two Sum" /></label>
        <label className="text-sm">Difficulty<select className={INPUT} value={f.difficulty} onChange={(e) => set("difficulty", e.target.value)}><option value="">—</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label className="text-sm">Topic<input className={INPUT} value={f.topic} onChange={(e) => set("topic", e.target.value)} maxLength={60} placeholder="arrays, dp…" /></label>
        <div className="col-span-2 empty:hidden"><Suggest label="Topics you've used" items={topics} value={f.topic} onPick={(t) => set("topic", t)} /></div>
        <label className="text-sm">Day<input type="date" max={today} className={INPUT} value={f.date} onChange={(e) => set("date", e.target.value)} required /></label>
        <label className="text-sm">Link<input className={INPUT} value={f.url} onChange={(e) => set("url", e.target.value)} maxLength={500} placeholder="https://…" /></label>
        <label className="col-span-2 text-sm">What you learned / the trick<textarea className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" rows={3} value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={5000} /></label>
      </div>
      <FormError error={error && `${error} Links must start with http.`} />
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Logging…" : "Log it"}</Button>
    </form>
  );
}

export function DeleteProblem({ id, title, note }: { id: string; title: string; note: string | null }) {
  return <ActButton icon="delete" url={`/api/practice/${id}`} method="DELETE" ask={`Delete “${title}”? Its note and practice details go too.`} preview={note} aria-label={`Delete ${title}`}>Delete</ActButton>;
}

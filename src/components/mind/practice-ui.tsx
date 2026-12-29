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
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      void act("/api/practice", "POST", { id: newId(), date: f.date, title: f.title, difficulty: f.difficulty || null, topic: f.topic || null, url: f.url || null, note: f.note || null }, () => setF({ ...f, title: "", url: "", note: "" }));
    }}>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm text-text-secondary">Problem<input className={INPUT} value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={200} placeholder="Two Sum" /></label>
        <label className="text-sm text-text-secondary">Difficulty<select className={INPUT} value={f.difficulty} onChange={(e) => set("difficulty", e.target.value)}><option value="">Not set</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label className="text-sm text-text-secondary">Topic<input className={INPUT} value={f.topic} onChange={(e) => set("topic", e.target.value)} maxLength={60} placeholder="arrays, dp…" /></label>
        <div className="col-span-2 empty:hidden"><Suggest label="Topics you've used" items={topics} value={f.topic} onPick={(t) => set("topic", t)} /></div>
      </div>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Add a note, a link or another day</summary>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className="col-span-2 text-sm text-text-secondary">What you learned, or the trick<textarea className={`${INPUT} h-auto py-2`} rows={3} value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={5000} /></label>
          <label className="text-sm text-text-secondary">Day<input type="date" max={today} className={INPUT} value={f.date} onChange={(e) => set("date", e.target.value)} required /></label>
          <label className="text-sm text-text-secondary">Link<input className={INPUT} value={f.url} onChange={(e) => set("url", e.target.value)} maxLength={500} placeholder="https://…" /></label>
        </div>
      </details>
      <FormError error={error && `${error} Links must start with http.`} />
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Logging…" : "Log it"}</Button>
    </form>
  );
}

export function DeleteProblem({ id, title, note }: { id: string; title: string; note: string | null }) {
  return <ActButton icon="delete" url={`/api/practice/${id}`} method="DELETE" ask={`Delete “${title}”? Its note and practice details go too.`} preview={note} aria-label={`Delete ${title}`}>Delete</ActButton>;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { useIdeaForm, type Idea } from "@/components/mind/use-ideas";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { chip } from "@/components/ui/chip";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { IDEA_FOLDERS, IDEA_STATUSES, type IdeaStatus } from "@/lib/mind-shared";

function IdeaFields({ title, setTitle, body, setBody, status, setStatus, error, short }: ReturnType<typeof useIdeaForm> & { /** Only the idea itself, until there is one. */ short?: boolean }) {
  return (
    <>
      <label className="block text-sm text-text-secondary">Idea<input className={cn(INPUT_CLASS, "text-base")} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} /></label>
      {short ? null : <div className="folder-in origin-top space-y-3">
      <label className="block text-sm text-text-secondary">Details (optional)<textarea className={`${INPUT_CLASS} field-sizing-content h-auto max-h-64 min-h-16 py-2`} rows={2} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} /></label>
      <div role="radiogroup" aria-label="Status" className="flex flex-wrap gap-2">
        {IDEA_STATUSES.map((s) => <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)} className={chip(status === s)}>{IDEA_FOLDERS[s].label}</button>)}
      </div>
      </div>}
      <FormError error={error} />
    </>
  );
}

export function AddIdea() {
  const form = useIdeaForm();
  return (
    <form className="space-y-3" onSubmit={form.submit}>
      <IdeaFields {...form} short={!form.title.trim() && !form.body} />
      <Button type="submit" variant="primary" disabled={form.pending}>{form.pending ? "Saving…" : "Capture"}</Button>
    </form>
  );
}

export const StatusCount = ({ status, count }: { status: IdeaStatus; count: number }) => (
  <span className="text-[0.9375rem] font-semibold">{IDEA_FOLDERS[status].label} <span data-numeric className="font-normal text-text-muted">{count}</span></span>
);

/** A folder as a home screen shows one: the newest four inside it, its name underneath. */
export function IdeaFolder({ status, count, peek, empty }: { status: IdeaStatus; count: number; peek: { id: string; title: string }[]; empty: string }) {
  return (
    <Link href={`/ideas?status=${status}`} className="press block">
      <span aria-hidden className={`mb-2 grid aspect-square grid-cols-2 grid-rows-2 gap-1.5 rounded-card border p-1.5 ${count ? "border-transparent bg-mind/20" : "border-dashed border-border-strong"}`}>
        {count
          ? peek.map((idea) => <span key={idea.id} className="overflow-hidden rounded-[calc(var(--radius)*0.5)] bg-surface p-2"><span className="line-clamp-4 text-xs leading-[1.3] break-words text-text-secondary">{idea.title}</span></span>)
          : <span className="col-span-2 row-span-2 place-self-center px-3 text-center text-[0.8125rem] text-pretty text-text-muted">{empty}</span>}
      </span>
      <StatusCount status={status} count={count} />
    </Link>
  );
}

/** `when` arrives written out, because only the server knows your time zone. */
export function IdeaCard({ idea, when, at }: { idea: Idea; when: string; at: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <li className="rounded-card bg-surface py-1 pr-1 pb-3 pl-4">
      <div className="flex items-start">
        <h3 className="min-w-0 flex-1 py-3 text-[0.9375rem] leading-5 font-semibold break-words">{idea.title}</h3>
        <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${idea.title}`} onClick={() => setEditing(true)}><Pencil className="size-[1.125rem]" aria-hidden /></Button>
        <ActButton icon="delete" url={`/api/ideas/${idea.id}`} method="DELETE" ask={`Delete “${idea.title}”?`} preview={idea.body} aria-label={`Delete ${idea.title}`}>Delete</ActButton>
      </div>
      {idea.body ? <IdeaBody text={idea.body} /> : null}
      <p className="text-xs text-text-muted"><time dateTime={at}>{when}</time></p>
      {editing ? <EditIdea idea={idea} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

function IdeaBody({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  // Judged by length, not measured: anything shorter is simply shown whole, so nothing is ever cut without a way to see it.
  const long = text.length > 160 || text.split("\n").length > 4;
  return (
    <div className="mb-2 pr-3">
      <p onClick={() => setOpen(true)} className={`text-sm break-words whitespace-pre-wrap text-text-secondary ${long && !open ? "line-clamp-3" : ""}`}>{text}</p>
      {long ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 pr-4 text-sm text-accent">{open ? "Show less" : "Show more"}</button> : null}
    </div>
  );
}

function EditIdea({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const form = useIdeaForm(idea, onClose);
  return (
    <Sheet label={`Edit ${idea.title}`} onClose={onClose}>
      <form className="space-y-3 p-5" onSubmit={form.submit}>
        <IdeaFields {...form} />
        <div className="flex gap-2 pt-1">
          <Button type="button" className="h-12 flex-1" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" className="h-12 flex-1" disabled={form.pending}>{form.pending ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Sheet>
  );
}

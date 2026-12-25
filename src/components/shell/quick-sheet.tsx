"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, SlidersHorizontal, X } from "lucide-react";
import { MacroForm } from "@/components/food/daily-goals";
import { RegularRow } from "@/components/finance/regular-row";
import { NoteBox } from "@/components/ui/note-log";
import { MeasureToday } from "@/components/metrics/measure-today";
import { CAPTURE_KINDS, useQuickCapture } from "@/components/shell/use-quick-capture";
import { useQuickSheet } from "@/components/shell/use-quick-sheet";
import { HabitsCard } from "@/components/today/habits-card";
import { TodayChallenges } from "@/components/today/plan-card";
import { QuickMoney } from "@/components/today/quick-money";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { chip } from "@/components/ui/chip";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { addPath, MODULES } from "@/config/modules";
import type { Quick } from "@/lib/queries/quick";
import { movePart, QUICK_PARTS, type QuickPart, type QuickSettings } from "@/lib/quick-shared";

/**
 * Behind the plus: whatever you're tracking today, filled in on the spot. Track lists everything there is;
 * this is only what is live now, and you choose what shows, in what order.
 */
export default function QuickSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { data, failed, load, configure, unsaved, retry } = useQuickSheet();
  const [choosing, setChoosing] = useState(false);

  // A native dialog brings the back gesture, Escape and focus handling with it.
  useEffect(() => { ref.current?.showModal(); }, []);
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Following a link to a page closes the sheet over it.
      onClick={(e) => { if (e.target === ref.current || (e.target as Element).closest("a")) close(); }}
      aria-label="Fill in today"
      className="sheet-in fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl bg-bg p-4 text-text backdrop:bg-black/50 lg:hidden"
      style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
    >
      <div className="mb-3 flex items-center gap-1">
        <h2 className="flex-1 font-display text-lg font-semibold">{choosing ? "Make it yours" : "Fill in today"}</h2>
        {data ? <Button type="button" variant="ghost" size="sm" className="h-11" aria-pressed={choosing} onClick={() => setChoosing(!choosing)}>{choosing ? "Done" : <><SlidersHorizontal className="size-4" aria-hidden />Choose</>}</Button> : null}
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-lg text-text-muted hover:bg-surface-2"><X className="size-5" /></button>
      </div>
      {failed ? <p role="alert" className="mb-3 text-sm text-text-secondary">Couldn&apos;t load today. <button type="button" onClick={load} className="min-h-11 px-2 text-accent underline">Try again</button></p> : null}
      {unsaved ? <p role="alert" className="mb-3 text-sm text-critical">That change didn&apos;t save. <button type="button" onClick={retry} className="min-h-11 px-2 underline">Try again</button></p> : null}
      {data ? (choosing ? <Chooser data={data} onChange={configure} /> : <Today data={data} />) : failed ? null : <p role="status" className="py-8 text-center text-sm text-text-muted">Loading today…</p>}
    </dialog>
  );
}

function Today({ data }: { data: Quick }) {
  const hidden = new Set(data.hidden), shown = (key: string) => !hidden.has(key);
  const habits = data.habits.filter((h) => shown(`habit:${h.id}`));
  const challenges = data.challenges.filter((c) => shown(`challenge:${c.id}`));
  const goals = data.goals.filter((g) => shown(`goal:${g.id}`));
  const measures = data.measures.filter((m) => shown(`metric:${m.id}`));
  const parts: Record<QuickPart, React.ReactNode> = {
    habits: habits.length ? <HabitsCard initial={{ habits: data.habits, progression: data.progression }} today={data.today} userId={data.userId} hide={hidden} /> : null,
    challenges: challenges.length ? <TodayChallenges challenges={challenges} today={data.today} /> : null,
    tasks: shown("tasks") && data.tasks.length ? (
      <Section title="Tasks">
        <ul className="divide-y divide-border">{data.tasks.map((t) => <li key={t.id} className="flex min-h-14 items-center gap-3"><Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate py-3 text-sm">{t.title}</Link><ActButton url={`/api/tasks/${t.id}/complete`} method="POST" aria-label={`Done: ${t.title}`}>Done</ActButton></li>)}</ul>
      </Section>
    ) : null,
    goals: goals.length ? (
      <Section title="Goals">
        <ul className="divide-y divide-border">{goals.map((g) => <li key={g.id} className="py-2"><p className="text-sm">{g.title}</p>{g.today ? <p className="mt-1 text-xs text-text-muted">Today: {g.today}</p> : null}<NoteBox url={`/api/goals/${g.id}/notes`} title={g.title} today={data.today} /></li>)}</ul>
      </Section>
    ) : null,
    measures: measures.length ? (
      <Section title="Measures">
        <ul className="divide-y divide-border">{measures.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 truncate text-sm">{m.name}{m.unit ? <span className="text-xs text-text-muted"> {m.unit}</span> : null}</span><MeasureToday {...m} today={data.today} /></li>)}</ul>
      </Section>
    ) : null,
    macros: shown("macros") ? <MacroForm today={data.today} yesterday={data.yesterday} initial={data.macros} /> : null,
    money: shown("money") ? (
      <Section title="Money">
        {data.regular.length ? <div className="space-y-2">{data.regular.map((r) => <RegularRow key={r.id} item={r} today={data.today} currency={data.currency} />)}</div> : null}
        <QuickMoney accounts={data.accounts} choices={data.choices} today={data.today} currency={data.currency} />
      </Section>
    ) : null,
    capture: shown("capture") ? <Capture today={data.today} /> : null,
  };
  return (
    <div className="space-y-4">
      {data.links.length ? (
        <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
          {data.links.map((key) => { const m = MODULES[key]; return <Link key={key} href={addPath(m)} className={chip(false)}><m.icon className="size-4" aria-hidden />{m.label}</Link>; })}
        </nav>
      ) : null}
      {data.order.map((key) => <Fragment key={key}>{parts[key]}</Fragment>)}
      <Link href="/track" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Everything you can track</Link>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded-card bg-surface p-4"><h3 className="mb-1 text-sm font-semibold text-text-secondary">{title}</h3>{children}</section>
);

/** Get it out of your head first, then say what it is. */
function Capture({ today }: { today: string }) {
  const { text, saved, error, disabled, type, capture } = useQuickCapture(today);
  return (
    <section aria-label="Quick capture" className="rounded-card bg-surface p-4">
      <label className="block text-sm font-semibold text-text-secondary">On your mind
        <textarea rows={2} maxLength={2000} value={text} onChange={(e) => type(e.target.value)} placeholder="Call the dentist, an idea, anything" className={`${INPUT_CLASS} h-auto py-2 font-normal`} />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {CAPTURE_KINDS.map((k) => <Button key={k.label} type="button" size="sm" className="h-11" disabled={disabled} onClick={() => capture(k)}>{k.label}</Button>)}
        {saved ? <p role="status" className="text-sm text-good">{saved}</p> : null}
      </div>
      <FormError error={error} />
    </section>
  );
}

/** Shortcuts, then every part you could see: in your order, each with what's in it. */
function Chooser({ data, onChange }: { data: Quick; onChange: (change: QuickSettings) => void }) {
  const items: Partial<Record<QuickPart, { key: string; label: string }[]>> = {
    habits: data.habits.map((h) => ({ key: `habit:${h.id}`, label: h.name })),
    challenges: data.challenges.map((c) => ({ key: `challenge:${c.id}`, label: c.name })),
    goals: data.goals.map((g) => ({ key: `goal:${g.id}`, label: g.title })),
    measures: data.measures.map((m) => ({ key: `metric:${m.id}`, label: m.name })),
  };
  const parts = data.order.filter((part) => items[part]?.length !== 0);
  const hidden = new Set(data.hidden);
  const tick = (key: string, label: string, className: string) => (
    <label key={key} className={`flex min-h-11 min-w-0 items-center gap-3 text-sm ${className}`}>
      <input type="checkbox" checked={!hidden.has(key)} onChange={(e) => onChange({ hidden: e.target.checked ? data.hidden.filter((k) => k !== key) : [...data.hidden, key] })} className="size-5" />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );
  return (
    <div className="space-y-4">
      <section aria-label="Shortcuts" className="rounded-card bg-surface p-4">
        <h3 className="text-sm font-semibold text-text-secondary">Shortcuts</h3>
        <p className="mt-0.5 mb-3 text-xs text-text-muted">Tap what you add most. They sit at the top, one tap from a new entry.</p>
        <div className="flex flex-wrap gap-2">
          {Object.values(MODULES).map((m) => {
            const on = data.links.includes(m.key);
            return <button key={m.key} type="button" aria-pressed={on} onClick={() => onChange({ links: on ? data.links.filter((k) => k !== m.key) : [...data.links, m.key] })} className={chip(on)}><m.icon className="size-4" aria-hidden />{m.label}</button>;
          })}
        </div>
      </section>
      {parts.map((part, i) => {
        const name = QUICK_PARTS[part], own = items[part];
        const move = (by: -1 | 1) => onChange({ order: movePart(data.order, part, by, parts) });
        return (
          <section key={part} aria-label={name} className="rounded-card bg-surface py-2 pr-2 pl-4">
            <div className="flex items-center">
              {own ? <h3 className="flex-1 text-sm font-semibold text-text-secondary">{name}</h3> : tick(part, name, "flex-1 font-semibold text-text-secondary")}
              <Button type="button" size="icon" variant="ghost" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(-1)}><ChevronUp className="size-5" /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={`Move ${name} down`} disabled={i === parts.length - 1} onClick={() => move(1)}><ChevronDown className="size-5" /></Button>
            </div>
            {own?.map((o) => tick(o.key, o.label, ""))}
          </section>
        );
      })}
      <p className="text-xs text-text-muted">Hiding something here only takes it off this sheet. It carries on everywhere else.</p>
    </div>
  );
}

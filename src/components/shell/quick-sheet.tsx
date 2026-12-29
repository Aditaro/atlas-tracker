"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, SlidersHorizontal, X, type LucideIcon } from "lucide-react";
import { MacroForm } from "@/components/food/daily-goals";
import { RegularRow } from "@/components/finance/regular-row";
import { NoteBox } from "@/components/ui/note-log";
import { MeasureToday } from "@/components/metrics/measure-today";
import { useQuickBox } from "@/components/shell/use-quick-box";
import { useQuickSheet, useSheetHabits } from "@/components/shell/use-quick-sheet";
import { HabitsCard } from "@/components/today/habits-card";
import { TodayChallenges } from "@/components/today/plan-card";
import { QuickMoney } from "@/components/today/quick-money";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { chip } from "@/components/ui/chip";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { addPath, lens, MODULES, type ModuleDef } from "@/config/modules";
import { shortDate } from "@/lib/dates";
import type { Quick } from "@/lib/queries/quick";
import { LONGEST, type Meaning } from "@/lib/quick-parse";
import { leftOf, movePart, nextUp, QUICK_PARTS, type QuickPart, type QuickSettings } from "@/lib/quick-shared";

/**
 * Behind the plus: a box that understands what you type, the next few things to do, and everything you're tracking
 * today, folded. Track lists everything there is; this is only what is live now, in the order you choose.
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
      <div className="mb-2 flex items-center gap-1">
        <h2 className="flex-1 font-display text-xl font-semibold">{choosing ? "Make it yours" : "Fill in today"}</h2>
        {data ? <Button type="button" variant="ghost" size="sm" className="h-11" aria-pressed={choosing} onClick={() => setChoosing(!choosing)}>{choosing ? "Done" : <><SlidersHorizontal className="size-4" aria-hidden />Choose</>}</Button> : null}
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-lg text-text-muted hover:bg-surface-2"><X className="size-5" /></button>
      </div>
      {failed ? <p role="alert" className="mb-3 text-sm text-text-secondary">Couldn&apos;t load today. <button type="button" onClick={load} className="min-h-11 px-2 text-accent underline">Try again</button></p> : null}
      {unsaved ? <p role="alert" className="mb-3 text-sm text-critical">That change didn&apos;t save. <button type="button" onClick={retry} className="min-h-11 px-2 underline">Try again</button></p> : null}
      {data ? (choosing ? <Chooser data={data} onChange={configure} /> : <Today data={data} />) : failed ? null : <p role="status" className="py-8 text-center text-sm text-text-muted">Loading today…</p>}
    </dialog>
  );
}

const ICONS: Record<QuickPart, { icon: LucideIcon; family?: string }> = {
  habits: MODULES.habits, challenges: lens("challenges"), tasks: MODULES.tasks, goals: lens("goals"), measures: MODULES.metrics, macros: MODULES.food, money: MODULES.finance,
};
const KINDS: Record<Meaning["kind"], ModuleDef> = {
  spent: MODULES.finance, received: MODULES.finance, invested: MODULES.finance, workout: MODULES.fitness, measure: MODULES.metrics, habit: MODULES.habits, task: MODULES.tasks, idea: MODULES.ideas, note: MODULES.notes,
};

function Today({ data }: { data: Quick }) {
  const habits = useSheetHabits(data), box = useQuickBox(data, habits), input = useRef<HTMLTextAreaElement>(null);
  const next = nextUp({ ...data, habits, repeat: box.justSaved ? null : data.repeat }, box.id);
  return (
    <div className="space-y-5">
      <Box box={box} input={input} />
      {next.length ? (
        <section aria-label="Next up">
          <h3 className="font-display text-base font-semibold">Next up</h3>
          <Rows>
            {next.map((n) => (
              <Row key={n.key} lead={<Tile icon={ICONS[n.part].icon} family={ICONS[n.part].family} />} title={n.title} detail={n.why}>
                <Button type="button" size="sm" className="h-11 shrink-0" disabled={box.busy} aria-label={`${n.button}: ${n.title}`}
                  onClick={() => { if ("fill" in n) { box.type(n.fill); input.current?.focus(); } else void box.save(n); }}>{n.button}</Button>
              </Row>
            ))}
          </Rows>
        </section>
      ) : null}
      {data.links.length ? (
        <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
          {data.links.map((key) => { const m = MODULES[key]; return <Link key={key} href={addPath(m)} className={chip(false)}><m.icon className="size-4" aria-hidden />{m.label}</Link>; })}
        </nav>
      ) : null}
      <Parts data={data} habits={habits} />
    </div>
  );
}

/** Say it your way. What it will save shows as you type, and nothing is saved until you tap. */
function Box({ box, input }: { box: ReturnType<typeof useQuickBox>; input: React.Ref<HTMLTextAreaElement> }) {
  const { text, meaning, others, type, pick, save, busy, error, last, undo } = box;
  return (
    <form className="cut-card bg-surface p-4" onSubmit={(e) => { e.preventDefault(); if (meaning) void save(meaning, text); }}>
      <label className="block text-[0.9375rem] font-semibold">Type anything
        <textarea ref={input} rows={1} maxLength={LONGEST} value={text} onChange={(e) => type(e.target.value)} placeholder="groceries 975 card" className={`${INPUT_CLASS} mt-2 field-sizing-content h-auto max-h-40 min-h-12 resize-none py-3 text-base font-normal`} />
      </label>
      {meaning ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <Tile icon={KINDS[meaning.kind].icon} family={KINDS[meaning.kind].family} />
            <p aria-live="polite" className="line-clamp-3 min-w-0 flex-1 text-[0.9375rem] text-pretty break-words">{meaning.says}</p>
            <Button type="submit" variant="primary" className="shrink-0" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </div>
          <div role="group" aria-label="Or save it as" className="mt-3 flex flex-wrap gap-2">
            {others.map((m) => { const { icon: Icon } = KINDS[m.kind]; return <button key={m.key} type="button" onClick={() => pick(m.key)} className={`${chip(false)} max-w-full`}><Icon className="size-4 shrink-0" aria-hidden /><span className="truncate">{m.chip}</span></button>; })}
          </div>
        </>
      ) : last ? (
        <div className="mt-2 flex min-h-11 items-center gap-2">
          <p role="status" className="flex min-w-0 flex-1 items-center gap-2 text-[0.9375rem]"><Check className="check-in size-4 shrink-0 text-good" aria-hidden /><span className="truncate"><span className="sr-only">Saved. </span>{last.did}</span></p>
          {last.undo ? <Button type="button" variant="ghost" size="sm" className="h-11 shrink-0" disabled={busy} aria-label={`Undo: ${last.did}`} onClick={undo}>Undo</Button> : null}
        </div>
      ) : <p className="mt-2 text-[0.8125rem] text-text-muted">Money, a workout, a measure, a habit, a task or a thought.</p>}
      <FormError error={error} />
    </form>
  );
}

/** Everything active today, folded, in your order. */
function Parts({ data, habits }: { data: Quick; habits: Quick["habits"] }) {
  const hidden = new Set(data.hidden), shown = (key: string) => !hidden.has(key);
  const ticks = habits.filter((h) => shown(`habit:${h.id}`)), counted = ticks.filter((h) => !h.resting);
  const challenges = data.challenges.filter((c) => shown(`challenge:${c.id}`));
  const goals = data.goals.filter((g) => shown(`goal:${g.id}`));
  const measures = data.measures.filter((m) => shown(`metric:${m.id}`));
  const due = data.regular.filter((r) => r.inDays <= 0).length;
  /** What it says while folded, and what is inside. */
  const parts: Record<QuickPart, { says: string; inside: React.ReactNode } | null> = {
    habits: ticks.length ? { says: counted.length ? leftOf(counted.filter((h) => h.progress < 1).length, counted.length) : "Resting today",
      inside: <div className="[&>section]:bg-transparent [&>section]:p-0 [&>section>header]:mb-1 [&>section>header]:justify-end [&>section>header>h2]:hidden"><HabitsCard initial={{ habits: data.habits, progression: data.progression }} today={data.today} userId={data.userId} hide={hidden} /></div> } : null,
    challenges: challenges.length ? { says: leftOf(challenges.filter((c) => !c.todayPassed).length, challenges.length),
      inside: <div className="[&>section>div:first-child]:justify-end [&>section>div:first-child>h2]:hidden"><TodayChallenges challenges={challenges} today={data.today} /></div> } : null,
    tasks: shown("tasks") && data.tasks.length ? { says: `${data.tasks.length} left`,
      inside: <Rows>{data.tasks.map((t) => <Row key={t.id} href={`/tasks/${t.id}`} title={t.title} detail={t.scheduledFor < data.today ? `Was for ${shortDate(t.scheduledFor, { relativeTo: data.today })}` : null}><ActButton url={`/api/tasks/${t.id}/complete`} method="POST" aria-label={`Done: ${t.title}`}>Done</ActButton></Row>)}</Rows> } : null,
    goals: goals.length ? { says: leftOf(goals.filter((g) => !g.today).length, goals.length),
      inside: <Rows>{goals.map((g) => <li key={g.id} className="py-3"><p className="text-[0.9375rem] font-medium">{g.title}</p>{g.today ? <p className="mt-1 text-[0.8125rem] text-text-muted">Today: {g.today}</p> : null}<NoteBox url={`/api/goals/${g.id}/notes`} title={g.title} today={data.today} /></li>)}</Rows> } : null,
    measures: measures.length ? { says: leftOf(measures.filter((m) => m.value === null).length, measures.length),
      inside: <Rows>{measures.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 truncate text-[0.9375rem]">{m.name}{m.unit ? <span className="text-[0.8125rem] text-text-muted"> {m.unit}</span> : null}</span><MeasureToday {...m} today={data.today} /></li>)}</Rows> } : null,
    macros: shown("macros") ? { says: data.macros[data.today] ? "Filled in" : "Not filled in",
      // It folds itself once it's filled in, and then its own heading opens it again.
      inside: <div className="[&>details]:border-0 [&>details]:bg-transparent [&>details]:p-0 [&>details[open]>summary]:hidden"><MacroForm today={data.today} yesterday={data.yesterday} initial={data.macros} /></div> } : null,
    money: shown("money") ? { says: due ? `${due} due` : "Nothing due",
      inside: <>
        {data.regular.length ? <div className="space-y-2">{data.regular.map((r) => <RegularRow key={r.id} item={r} today={data.today} currency={data.currency} />)}</div> : null}
        <QuickMoney accounts={data.accounts} choices={data.choices} today={data.today} currency={data.currency} />
      </> } : null,
  };
  return (
    <section aria-label="Everything for today">
      <h3 className="font-display text-base font-semibold">Everything for today</h3>
      <div className="divide-y divide-border">
        {data.order.map((key) => { const part = parts[key]; return part ? <Fold key={key} icon={ICONS[key].icon} family={ICONS[key].family} name={QUICK_PARTS[key]} says={part.says}>{part.inside}</Fold> : null; })}
      </div>
      <Link href="/track" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Everything you can track</Link>
    </section>
  );
}

/** One line until you open it. What's inside is only built then, and stays, so nothing half typed is lost. */
function Fold({ name, says, icon, family, children }: { name: string; says: string; icon: LucideIcon; family?: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details onToggle={(e) => { if (e.currentTarget.open) setOpened(true); }}>
      <summary className="press flex min-h-12 cursor-pointer items-center gap-3 py-1">
        <Tile icon={icon} family={family} />
        <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{name}</span>
        <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{says}</span>
      </summary>
      {opened ? <div className="pb-4">{children}</div> : null}
    </details>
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
    <label key={key} className={`flex min-h-11 min-w-0 items-center gap-3 ${className}`}>
      <input type="checkbox" checked={!hidden.has(key)} onChange={(e) => onChange({ hidden: e.target.checked ? data.hidden.filter((k) => k !== key) : [...data.hidden, key] })} className="size-5" />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );
  return (
    <div className="space-y-6">
      <section aria-label="Shortcuts">
        <h3 className="font-display text-base font-semibold">Shortcuts</h3>
        <p className="mt-0.5 mb-3 text-[0.8125rem] text-text-muted">Tap what you add most. They sit under Next up, one tap from a new entry.</p>
        <div className="flex flex-wrap gap-2">
          {Object.values(MODULES).map((m) => {
            const on = data.links.includes(m.key);
            return <button key={m.key} type="button" aria-pressed={on} onClick={() => onChange({ links: on ? data.links.filter((k) => k !== m.key) : [...data.links, m.key] })} className={chip(on)}><m.icon className="size-4" aria-hidden />{m.label}</button>;
          })}
        </div>
      </section>
      <div className="divide-y divide-border">
      {parts.map((part, i) => {
        const name = QUICK_PARTS[part], own = items[part];
        const move = (by: -1 | 1) => onChange({ order: movePart(data.order, part, by, parts) });
        return (
          <section key={part} aria-label={name} className="py-2">
            <div className="flex items-center">
              {own ? <h3 className="flex-1 font-display text-base font-semibold">{name}</h3> : tick(part, name, "flex-1 font-display text-base font-semibold")}
              <Button type="button" size="icon" variant="ghost" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(-1)}><ChevronUp className="size-5" /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={`Move ${name} down`} disabled={i === parts.length - 1} onClick={() => move(1)}><ChevronDown className="size-5" /></Button>
            </div>
            {own?.map((o) => tick(o.key, o.label, "text-[0.9375rem]"))}
          </section>
        );
      })}
      </div>
      <p className="text-[0.8125rem] text-text-muted">Hiding something here only takes it off this sheet. It carries on everywhere else.</p>
    </div>
  );
}

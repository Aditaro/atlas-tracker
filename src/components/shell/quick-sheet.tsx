"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { MacroForm } from "@/components/food/daily-goals";
import { RegularRow } from "@/components/finance/regular-row";
import { GoalNoteBox } from "@/components/goals/goal-notes";
import { MeasureToday } from "@/components/metrics/measure-today";
import { HabitsCard } from "@/components/today/habits-card";
import { TodayChallenges } from "@/components/today/plan-card";
import { QuickMoney } from "@/components/today/quick-money";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";
import { jsonRequest, SAVED_EVENT } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { Quick } from "@/lib/queries/quick";

/**
 * Behind the plus: whatever you're tracking today, filled in on the spot. Track lists everything there is;
 * this is only what is live now, and you choose which of it shows.
 */
export default function QuickSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Quick | null>(null);
  const [failed, setFailed] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const load = useCallback(async () => {
    const r = await jsonRequest("/api/quick", "GET");
    // What you chose to hide is only ever changed here, so a slower reply can't undo a newer tick.
    if (r.ok) setData((now) => ({ ...(r.body as Quick), ...(now ? { hidden: now.hidden } : {}) }));
    setFailed(!r.ok);
  }, []);
  // A native dialog brings the back gesture, Escape and focus handling with it.
  useEffect(() => {
    ref.current?.showModal();
    const first = setTimeout(load); // after the sheet is up, so opening it never waits
    window.addEventListener(SAVED_EVENT, load);
    return () => { clearTimeout(first); window.removeEventListener(SAVED_EVENT, load); };
  }, [load]);
  const close = () => ref.current?.close();

  async function setHidden(hidden: string[]) {
    if (!data) return;
    const before = data.hidden;
    setData({ ...data, hidden });
    if (!(await jsonRequest("/api/quick", "PUT", { hidden })).ok) setData((now) => now && { ...now, hidden: before });
  }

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
        <h2 className="flex-1 font-display text-lg font-semibold">{choosing ? "Choose what shows" : "Fill in today"}</h2>
        {data ? <Button type="button" variant="ghost" size="sm" className="h-11" aria-pressed={choosing} onClick={() => setChoosing(!choosing)}>{choosing ? "Done" : <><SlidersHorizontal className="size-4" aria-hidden />Choose</>}</Button> : null}
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-lg text-text-muted hover:bg-surface-2"><X className="size-5" /></button>
      </div>
      {failed ? <p role="alert" className="mb-3 text-sm text-text-secondary">Couldn&apos;t load today. <button type="button" onClick={load} className="min-h-11 px-2 text-accent underline">Try again</button></p> : null}
      {data ? (choosing ? <Chooser data={data} onChange={setHidden} /> : <Today data={data} />) : failed ? null : <p role="status" className="py-8 text-center text-sm text-text-muted">Loading today…</p>}
    </dialog>
  );
}

function Today({ data }: { data: Quick }) {
  const hidden = new Set(data.hidden), shown = (key: string) => !hidden.has(key);
  const habits = data.habits.filter((h) => shown(`habit:${h.id}`));
  const challenges = data.challenges.filter((c) => shown(`challenge:${c.id}`));
  const goals = data.goals.filter((g) => shown(`goal:${g.id}`));
  const measures = data.measures.filter((m) => shown(`metric:${m.id}`));
  return (
    <div className="space-y-4">
      {habits.length ? <HabitsCard initial={{ habits: data.habits, progression: data.progression }} today={data.today} userId={data.userId} hide={hidden} /> : null}
      {challenges.length ? <TodayChallenges challenges={challenges} today={data.today} /> : null}
      {shown("tasks") && data.tasks.length ? (
        <Section title="Tasks">
          <ul className="divide-y divide-border">{data.tasks.map((t) => <li key={t.id} className="flex min-h-14 items-center gap-3"><Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate py-3 text-sm">{t.title}</Link><ActButton url={`/api/tasks/${t.id}/complete`} method="POST" aria-label={`Done: ${t.title}`}>Done</ActButton></li>)}</ul>
        </Section>
      ) : null}
      {goals.length ? (
        <Section title="Goals">
          <ul className="divide-y divide-border">{goals.map((g) => <li key={g.id} className="py-2"><p className="text-sm">{g.title}</p>{g.today ? <p className="mt-1 text-xs text-text-muted">Today: {g.today}</p> : null}<GoalNoteBox goalId={g.id} title={g.title} today={data.today} /></li>)}</ul>
        </Section>
      ) : null}
      {measures.length ? (
        <Section title="Measures">
          <ul className="divide-y divide-border">{measures.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 truncate text-sm">{m.name}{m.unit ? <span className="text-xs text-text-muted"> {m.unit}</span> : null}</span><MeasureToday {...m} today={data.today} /></li>)}</ul>
        </Section>
      ) : null}
      {shown("macros") ? <MacroForm today={data.today} yesterday={data.yesterday} initial={data.macros} /> : null}
      {shown("money") ? (
        <Section title="Money">
          {data.regular.length ? <div className="space-y-2">{data.regular.map((r) => <RegularRow key={r.id} item={r} today={data.today} currency={data.currency} />)}</div> : null}
          <QuickMoney accounts={data.accounts} today={data.today} currency={data.currency} />
        </Section>
      ) : null}
      {shown("capture") ? <Capture today={data.today} /> : null}
      <Link href="/track" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Everything you can track</Link>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded-card bg-surface p-4"><h3 className="mb-1 text-sm font-semibold text-text-secondary">{title}</h3>{children}</section>
);

const KINDS = [
  { label: "Task", url: "/api/tasks", body: (text: string, today: string) => ({ title: text.slice(0, 200), scheduledFor: today }) },
  { label: "Idea", url: "/api/ideas", body: (text: string) => ({ title: text.slice(0, 200), body: text.length > 200 ? text : null }) },
  { label: "Note", url: "/api/notes", body: (text: string) => ({ title: text.split("\n")[0].slice(0, 160), bodyMd: text }) },
];

/** Get it out of your head first, then say what it is. */
function Capture({ today }: { today: string }) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(""), [saved, setSaved] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a retry can't store it twice
  return (
    <section aria-label="Quick capture" className="rounded-card bg-surface p-4">
      <label className="block text-sm font-semibold text-text-secondary">On your mind
        <textarea rows={2} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setSaved(""); }} placeholder="Call the dentist, an idea, anything" className={`${INPUT_CLASS} h-auto py-2 font-normal`} />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {KINDS.map((k) => <Button key={k.label} type="button" size="sm" className="h-11" disabled={pending || !text.trim()} onClick={() => void act(k.url, "POST", { id, ...k.body(text.trim(), today) }, () => { setText(""); setId(newId()); setSaved(`Saved as ${k.label === "Idea" ? "an" : "a"} ${k.label.toLowerCase()}`); })}>{k.label}</Button>)}
        {saved ? <p role="status" className="text-sm text-good">{saved}</p> : null}
      </div>
      <FormError error={error} />
    </section>
  );
}

function Chooser({ data, onChange }: { data: Quick; onChange: (hidden: string[]) => void }) {
  const groups = [
    { title: "Habits", items: data.habits.map((h) => ({ key: `habit:${h.id}`, label: h.name })) },
    { title: "Challenges", items: data.challenges.map((c) => ({ key: `challenge:${c.id}`, label: c.name })) },
    { title: "Goals", items: data.goals.map((g) => ({ key: `goal:${g.id}`, label: g.title })) },
    { title: "Measures", items: data.measures.map((m) => ({ key: `metric:${m.id}`, label: m.name })) },
    { title: "Everything else", items: [{ key: "tasks", label: "Tasks for today" }, { key: "macros", label: "Food totals" }, { key: "money", label: "Money" }, { key: "capture", label: "On your mind" }] },
  ].filter((g) => g.items.length);
  const hidden = new Set(data.hidden);
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <fieldset key={g.title} className="rounded-card bg-surface p-4">
          <legend className="float-left mb-1 w-full text-sm font-semibold text-text-secondary">{g.title}</legend>
          {g.items.map((i) => (
            <label key={i.key} className="flex min-h-11 w-full items-center gap-3 text-sm">
              <input type="checkbox" checked={!hidden.has(i.key)} onChange={(e) => onChange(e.target.checked ? data.hidden.filter((k) => k !== i.key) : [...data.hidden, i.key])} className="size-5 accent-accent" />
              <span className="min-w-0 truncate">{i.label}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="text-xs text-text-muted">Hiding something here only takes it off this sheet. It carries on everywhere else.</p>
    </div>
  );
}

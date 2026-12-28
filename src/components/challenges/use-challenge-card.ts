"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { ChallengeSummary } from "@/lib/queries/challenges";

type RuleValue = { done: boolean; value: string };

/** Today's ticks, amounts and notes for one challenge, and saving them. */
export function useChallengeCard(challenge: ChallengeSummary, today: string) {
  const router = useRouter();
  const initial = useMemo(() => Object.fromEntries(challenge.rules.map((rule) => {
    const logged = challenge.todayLogs.find((log) => log.ruleId === rule.id);
    return [rule.id, { done: logged?.done ?? false, value: (rule.kind === "note" ? logged?.note : logged?.value?.toString()) ?? "" }];
  })), [challenge.rules, challenge.todayLogs]);
  const [values, setValues] = useState<Record<string, RuleValue>>(initial);
  // The same challenge can be ticked from the plus. Take what the server says, except where you have since changed it here.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setValues((all) => Object.fromEntries(Object.entries(initial).map(([id, now]) => {
      const mine = all[id], was = seen[id];
      return [id, mine && was && (mine.done !== was.done || mine.value !== was.value) ? mine : now];
    })));
  }
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passed, setPassed] = useState(0);
  const measured = (ruleId: string) => challenge.rules.some((r) => r.id === ruleId && r.kind !== "bool");
  const isNote = (ruleId: string) => challenge.rules.some((r) => r.id === ruleId && r.kind === "note");
  const amounts = Object.fromEntries(Object.entries(values).filter(([id]) => measured(id)));

  /** A tick saves itself, like a habit; amounts wait for the button. Only what changed is sent, so quick taps can't undo each other. */
  async function save(changed: Record<string, RuleValue>) {
    if (!challenge.attempt) return;
    setPending(true);
    setError(null);
    const r = await jsonRequest(`/api/challenges/${challenge.id}/today`, "POST", {
      date: today,
      logs: Object.entries(changed).map(([ruleId, value]) => (isNote(ruleId) ? { ruleId, note: value.value } : { ruleId, done: value.done, ...(value.value === "" ? {} : { value: Number(value.value) }) })),
    }, Object.keys(changed).every((id) => !measured(id)) ? false : "Saved");
    if (!r.ok) {
      setError(r.body?.error ?? "That didn't save. Check your connection.");
      // A tick that didn't save must not look saved. A typed amount stays, to try again.
      setValues((all) => ({ ...all, ...Object.fromEntries(Object.entries(changed).filter(([id]) => !measured(id)).map(([id, v]) => [id, { ...v, done: !v.done }])) }));
      setPending(false);
      return;
    }
    setPassed((n) => (r.body?.passed ? n + 1 : 0));
    setPending(false);
    router.refresh();
  }

  const valueOf = (ruleId: string): RuleValue => values[ruleId] ?? { done: false, value: "" };

  return {
    valueOf, pending, error, passed,
    /** Something here is typed rather than ticked, so there is something for the button to save. */
    hasAmounts: Object.keys(amounts).length > 0,
    type: (ruleId: string, value: string) => setValues((all) => ({ ...all, [ruleId]: { ...valueOf(ruleId), value } })),
    tick: (ruleId: string, done: boolean) => {
      const next = { ...valueOf(ruleId), done };
      setValues((all) => ({ ...all, [ruleId]: next }));
      void save({ [ruleId]: next });
    },
    saveAmounts: () => void save(amounts),
  };
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { todayHabitsKey, type TodayPayload } from "@/components/today/use-habits-card";
import { jsonRequest } from "@/lib/api-client";
import { START, type SourceKind } from "@/lib/finance/say";
import { newId } from "@/lib/ids";
import { saveHabitLog } from "@/lib/offline-outbox-client";
import { readQuick, type Call } from "@/lib/quick-parse";
import type { Quick } from "@/lib/queries/quick";

type Doing = { did: string; save: Call; undo: Call | null; start?: SourceKind };

/** The box at the top of the plus and the taps under it: what a line means, saving it, and taking it back. */
export function useQuickBox(data: Quick, habits: TodayPayload["habits"]) {
  const router = useRouter(), queryClient = useQueryClient();
  const [text, setText] = useState(""), [picked, setPicked] = useState("");
  // Kept until it saves, so a retry can't store it twice.
  const [id, setId] = useState(newId);
  const [starts] = useState(() => ({ bank: newId(), card: newId(), cash: newId() }));
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ did: string; undo: Call | null; text: string } | null>(null);
  // "Log again" is a new purchase each time, so it goes until the sheet has read what was just saved.
  const [savedFrom, setSavedFrom] = useState<Quick | null>(null);
  // A ref, not state: two taps in one frame both see the old state.
  const inFlight = useRef(false);

  const meanings = readQuick(text, { ...data, habits }, id);
  const meaning = meanings.find((m) => m.key === picked) ?? meanings[0];

  async function send(call: Call): Promise<{ ok: boolean; error?: string }> {
    if (call.url !== "/api/habits/log") {
      const r = await jsonRequest(call.url, call.method, call.body, false);
      return { ok: r.ok, error: r.status === 409 ? r.body?.error : undefined };
    }
    // Habits can wait for a connection, and every list of them reads one copy.
    const log = call.body as { habitId: string; date: string; value: number }, key = todayHabitsKey(data.userId, data.today);
    try {
      const r = await saveHabitLog<TodayPayload>(data.userId, { ...log, logId: newId() });
      queryClient.setQueryData<TodayPayload>(key, (old) => r.kind === "saved" ? r.payload : old && log.date === data.today
        ? { ...old, habits: old.habits.map((h) => (h.id === log.habitId ? { ...h, value: log.value, progress: Math.min(1, log.value / h.targetValue) } : h)) } : old);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  async function run(work: () => Promise<{ ok: boolean; error?: string }>, failed: string, after: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(null);
    const r = await work();
    inFlight.current = false;
    setBusy(false);
    if (!r.ok) return setError(r.error ?? failed);
    after();
    setId(newId());
    setSavedFrom(data);
    navigator.vibrate?.(10);
    router.refresh();
  }

  /** Save one thing: what the box says, or a tap under it. `typed` is the line to give back if you undo it. */
  const save = (d: Doing, typed = "") => run(async () => {
    if (!d.start) return send(d.save);
    const made = await send({ url: "/api/finance/accounts", method: "POST", body: { id: starts[d.start], ...START[d.start], openingBalanceMinor: 0 } });
    return made.ok ? send({ ...d.save, body: { ...(d.save.body as object), accountId: starts[d.start] } }) : made;
  }, "That didn't save. Try again.", () => { setLast({ did: d.did, undo: d.undo, text: typed }); if (typed) { setText(""); setPicked(""); } });

  const undo = () => last?.undo && void run(() => send(last.undo!), "That didn't undo. Try again.", () => { if (last.text) setText((now) => now || last.text); setLast(null); });

  return {
    justSaved: savedFrom === data, text, meaning, busy, error, last, undo, save,
    others: meanings.filter((m) => m !== meaning).slice(0, 4),
    type: (value: string) => { setText(value); setError(null); if (value) setLast(null); else setPicked(""); },
    pick: setPicked, id,
  };
}

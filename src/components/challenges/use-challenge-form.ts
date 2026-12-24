"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { ChallengeInput } from "@/lib/challenges-shared";
import { challengeExample, CHALLENGE_EXAMPLES } from "@/lib/examples";
import { newId } from "@/lib/ids";

export type DraftRule = ChallengeInput["rules"][number];

function blankRule(): DraftRule {
  return { label: "", kind: "bool", targetValue: null, unit: null };
}

export function useChallengeForm(example?: string) {
  const router = useRouter();
  const picked = challengeExample(example);
  const [id] = useState(newId);
  const [name, setName] = useState(picked?.name ?? "");
  const [description, setDescription] = useState(picked?.description ?? "");
  const [durationDays, setDurationDays] = useState(picked?.durationDays ?? 30);
  const [strictMode, setStrictMode] = useState(picked?.strictMode ?? true);
  const [rules, setRules] = useState<DraftRule[]>(
    picked ? picked.rules.map((rule) => ({ ...rule })) : [blankRule()],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyExample(key: string) {
    const next = CHALLENGE_EXAMPLES[key];
    setName(next.name);
    setDescription(next.description);
    setDurationDays(next.durationDays);
    setStrictMode(next.strictMode);
    setRules(next.rules.map((rule) => ({ ...rule })));
  }

  function updateRule(index: number, patch: Partial<DraftRule>) {
    setRules((current) => current.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const r = await jsonRequest("/api/challenges", "POST", { id, name, description: description || null, durationDays, strictMode, rules });
    if (r.ok) {
      router.push("/challenges");
      router.refresh();
      return;
    }
    setError(r.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return {
    startedFromExample: Boolean(picked),
    name, setName, description, setDescription, durationDays, setDurationDays, strictMode, setStrictMode,
    rules, updateRule, applyExample,
    addRule: () => setRules((current) => [...current, blankRule()]),
    removeRule: (index: number) => setRules((current) => current.filter((_, i) => i !== index)),
    pending, error, submit,
  };
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { AppTheme } from "@/lib/settings-shared";

export type SettingsValues = {
  name: string | null;
  timezone: string;
  currency: string;
  theme: AppTheme;
  weekStartsOn: number;
  storageDays: number;
};

export function useSettingsForm(initial: SettingsValues) {
  const router = useRouter();
  const [name, setName] = useState(initial.name ?? "");
  const [timezone, setTimezone] = useState(initial.timezone);
  const [currency, setCurrency] = useState(initial.currency);
  const [theme, setTheme] = useState<AppTheme>(initial.theme);
  const [weekStartsOn, setWeekStartsOn] = useState(initial.weekStartsOn);
  const [storageDays, setStorageDays] = useState(initial.storageDays);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);

    const response = await jsonRequest("/api/settings", "PATCH", { name, timezone, currency, theme, weekStartsOn, storageDays });
    setPending(false);
    if (!response.ok) return setMessage(response.body?.error ?? "Settings could not be saved.");
    router.refresh();
  }

  /** Something here isn't saved yet. */
  const changed = name.trim() !== (initial.name ?? "") || timezone !== initial.timezone || currency !== initial.currency || theme !== initial.theme || weekStartsOn !== initial.weekStartsOn || storageDays !== initial.storageDays;

  return {
    changed, name, setName, timezone, setTimezone, currency, setCurrency, theme, setTheme,
    weekStartsOn, setWeekStartsOn, storageDays, setStorageDays, pending, message, save,
  };
}

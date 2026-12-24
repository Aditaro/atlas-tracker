"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { APP_THEMES, type AppTheme } from "@/lib/settings-shared";

type SettingsFormProps = {
  initial: {
    name: string | null;
    timezone: string;
    currency: string;
    theme: AppTheme;
    weekStartsOn: number;
  };
};

export function SettingsForm({ initial }: SettingsFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initial.name ?? "");
  const [timezone, setTimezone] = useState(initial.timezone);
  const [currency, setCurrency] = useState(initial.currency);
  const [theme, setTheme] = useState<AppTheme>(initial.theme);
  const [weekStartsOn, setWeekStartsOn] = useState(initial.weekStartsOn);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);

    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, timezone, currency, theme, weekStartsOn }),
    }).catch(() => null);
    const body = await response?.json().catch(() => null);

    if (!response?.ok) {
      setMessage(body?.error ?? "Settings could not be saved.");
      setPending(false);
      return;
    }

    setMessage("Saved.");
    setPending(false);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      <Card className="space-y-4">
        <CardHeader title="App" />
        <label className="block text-sm text-text-secondary">
          Appearance
          <select
            value={theme}
            onChange={(event) => setTheme(event.target.value as AppTheme)}
            className={INPUT}
          >
            {APP_THEMES.map((option) => (
              <option key={option} value={option}>
                {option[0].toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-text-secondary">
          Week starts on
          <select
            value={weekStartsOn}
            onChange={(event) => setWeekStartsOn(Number(event.target.value))}
            className={INPUT}
          >
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
            <option value={6}>Saturday</option>
          </select>
        </label>
      </Card>

      <Card className="space-y-4">
        <CardHeader title="Locale" />
        <label className="block text-sm text-text-secondary">
          Name <span className="text-text-muted">(optional)</span>
          <input value={name} onChange={(event) => setName(event.target.value)} className={INPUT} />
        </label>
        <label className="block text-sm text-text-secondary">
          Time zone
          <input value={timezone} onChange={(event) => setTimezone(event.target.value)} className={INPUT} />
          <span className="mt-1 block text-xs text-text-muted">
            This determines what counts as today for your calendar and habits.
          </span>
        </label>
        <label className="block text-sm text-text-secondary">
          Default currency
          <input
            value={currency}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            maxLength={3}
            className={INPUT}
          />
        </label>
      </Card>

      <Card>
        <CardHeader title="Reminders" />
        <p className="text-sm text-text-secondary">
          Daily, habit and task reminders are managed under Settings → Reminders. Focus timer alerts are configured on each device from its active timer:
          choose a built-in cue and opt into browser notifications there. Atlas
          does not promise an exact closed-app alarm or continuous music playback.
        </p>
      </Card>

      {message ? <p role="status" className="text-sm text-text-secondary">{message}</p> : null}
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}

const INPUT =
  "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

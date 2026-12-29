"use client";

import { Archive, CalendarRange, Coins, Globe, Palette, UserRound } from "lucide-react";
import { useSettingsForm, type SettingsValues } from "@/components/settings/use-settings-form";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { Tile } from "@/components/ui/rows";
import { APP_THEMES, type AppTheme } from "@/lib/settings-shared";
import { STORAGE_DAYS } from "@/lib/storage";

const INPUT = "h-11 w-full min-w-0 rounded-card border border-border bg-surface-2 px-3 text-sm text-text";

export function SettingsForm({ initial, children }: { initial: SettingsValues; /** Rows that open a page of their own, last in the second group. */ children?: React.ReactNode }) {
  const {
    changed, name, setName, timezone, setTimezone, currency, setCurrency, theme, setTheme,
    weekStartsOn, setWeekStartsOn, storageDays, setStorageDays, pending, message, save,
  } = useSettingsForm(initial);

  return (
    <form onSubmit={save} className="panels space-y-4">
      <section aria-label="You">
        <CardHeader title="You" />
        <div className="divide-y divide-border">
          <Setting icon={UserRound} title="Name" detail="Optional">
            <input value={name} onChange={(event) => setName(event.target.value)} className={INPUT} />
          </Setting>
          <Setting icon={Globe} title="Time zone" detail="Decides when today starts">
            <input value={timezone} onChange={(event) => setTimezone(event.target.value)} className={INPUT} />
          </Setting>
          <Setting icon={Coins} title="Currency">
            <input value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={3} className={INPUT} />
          </Setting>
        </div>
      </section>

      <section aria-label="App">
        <CardHeader title="App" />
        <div className="divide-y divide-border">
          <Setting icon={Palette} title="Appearance">
            <select value={theme} onChange={(event) => setTheme(event.target.value as AppTheme)} className={INPUT}>
              {APP_THEMES.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
            </select>
          </Setting>
          <Setting icon={CalendarRange} title="Week starts on">
            <select value={weekStartsOn} onChange={(event) => setWeekStartsOn(Number(event.target.value))} className={INPUT}>
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
              <option value={6}>Saturday</option>
            </select>
          </Setting>
          <Setting icon={Archive} title="Put away" detail="Finished things go to Storage after">
            <select value={storageDays} onChange={(event) => setStorageDays(Number(event.target.value))} className={INPUT}>
              {STORAGE_DAYS.map((days) => <option key={days} value={days}>{days === 0 ? "Never" : `${days} days`}</option>)}
            </select>
          </Setting>
        </div>
        {children}
      </section>

      {message ? <p role="alert" className="text-sm text-critical">{message}</p> : null}
      {/* Follows you down the page while something isn't saved, so a change is never lost by leaving. */}
      {changed || pending ? (
        <div className="check-in sticky bottom-20 z-10 lg:bottom-4">
          <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full shadow-lg sm:w-auto">{pending ? "Saving…" : "Save settings"}</Button>
        </div>
      ) : null}
    </form>
  );
}

/** One setting: what it is, and what it's set to at the end of the line. */
function Setting({ icon, title, detail, children }: { icon: typeof Archive; title: string; detail?: string; children: React.ReactNode }) {
  return (
    <label className="flex min-h-16 items-center gap-3 py-2">
      <Tile icon={icon} />
      <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium">{title}</span>{detail ? <span className="block text-[0.8125rem] text-pretty text-text-muted">{detail}</span> : null}</span>
      <span className="w-[42%] max-w-56 shrink-0">{children}</span>
    </label>
  );
}

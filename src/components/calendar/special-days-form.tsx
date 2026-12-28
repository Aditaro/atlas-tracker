"use client";

import { useSpecialDayForm, type SpecialDay } from "@/components/calendar/use-special-day-form";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";

/** Add one, or change `initial`. */
export function SpecialDayForm({ today, initial }: { today: string; initial?: SpecialDay }) {
  const { kind, setKind, name, setName, date, setDate, noYear, setNoYear, error, pending, submit } = useSpecialDayForm(today, initial);
  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-text-secondary">Type<select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}><option value="birthday">Birthday</option><option value="anniversary">Anniversary</option></select></label>
        <label className="text-sm text-text-secondary">Name<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /></label>
      </div>
      <label className="block text-sm text-text-secondary">Date<input type="date" className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      <div>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5" checked={noYear} onChange={(e) => setNoYear(e.target.checked)} />I don&apos;t know the year</label>
        <p className="text-xs text-text-muted">{noYear ? "Only the day and month are kept, so pick any year." : kind === "birthday" ? "With the year, Atlas shows the age they turn." : "With the year, Atlas counts the years."}</p>
      </div>
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : initial ? "Save changes" : "Add"}</Button>
    </form>
  );
}

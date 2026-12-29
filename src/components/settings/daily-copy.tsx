"use client";

import { copyLate, useCopies } from "@/components/settings/use-copies";
import { Button, buttonVariants } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { useClientValue } from "@/components/ui/use-client-value";
import { LOCALE } from "@/lib/dates";
import Link from "next/link";

const when = (at: number) => new Date(at).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** In the Android app: keep a copy of the newest backup in Google Drive, or wherever you point it. */
export function DailyCopy() {
  const { copy, go } = useCopies() ?? {};
  if (!copy || !go) return null;
  if (!copy.on) {
    return (
      <div className="space-y-2">
        <Button type="button" variant="primary" size="lg" className="w-full" onClick={() => go("choose")}>Keep a daily copy in Drive</Button>
        <p className="text-[0.8125rem] text-text-muted">Pick Drive, a folder, then Save. From then on Atlas updates that one file by itself, once a day on Wi-Fi. It never sees anything else in your account.</p>
      </div>
    );
  }
  const place = copy.drive ? "Google Drive" : "the place you picked";
  return (
    <div className="space-y-2">
      <p role="status" className="text-[0.9375rem]">
        {copy.busy ? `Copying to ${place}…` : copy.failed ? <span className="text-critical">The last copy to {place} didn&apos;t work. Atlas tries again by itself. If you moved or deleted the file, choose a new one.</span>
          : copy.at ? <>Copied to {place} <strong data-numeric>{when(copy.at)}</strong></> : `The first copy goes to ${place} after today's backup.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {copy.failed ? <Button type="button" disabled={copy.busy} onClick={() => go("now")}>Try now</Button> : null}
        <Button type="button" variant="ghost" onClick={() => go("choose")}>Choose another file</Button>
        <Button type="button" variant="ghost" onClick={async () => { if (await confirmFirst(`Stop copying to ${place}? The file already there stays.`, "Stop")) go("stop"); }}>Stop</Button>
      </div>
    </div>
  );
}

const thisMinute = () => Math.floor(Date.now() / 60_000);

/** On Home, only once the daily copy has failed for a week. */
export function CopyLate() {
  const { copy } = useCopies() ?? {}, minute = useClientValue(thisMinute, 0);
  if (!copy?.on || !copyLate(copy, minute * 60_000)) return null;
  return (
    <section aria-label="Backup copy" className="rise-in flex items-center gap-2 rounded-card border border-border bg-surface py-2 pr-1 pl-4">
      <p className="min-w-0 flex-1 text-sm">Your backup copy hasn&apos;t saved {copy.at ? <>since <span data-numeric>{when(copy.at)}</span></> : "yet"}.</p>
      <Link href="/settings" className={buttonVariants({ variant: "ghost" })}>Look</Link>
    </section>
  );
}

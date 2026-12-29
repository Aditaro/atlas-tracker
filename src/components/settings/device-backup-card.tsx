"use client";

import { DailyCopy } from "@/components/settings/daily-copy";
import { RestoreBackup } from "@/components/settings/restore-backup";
import { useDeviceBackups } from "@/components/settings/use-device-backups";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LOCALE } from "@/lib/dates";

const when = (name: string) => {
  const m = name.match(/^atlas-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)/);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : name;
};

export function DeviceBackupCard() {
  const backups = useDeviceBackups();
  return (
    <Card className="cut-card space-y-3 p-5">
      <h2 className="text-base font-semibold">Backups</h2>
      {backups?.length ? <p data-numeric className="font-display text-2xl leading-tight font-bold"><span className="block font-sans text-[0.8125rem] font-normal text-text-muted">Last backed up</span> {when(backups[0].name)}</p> : null}
      <p className="text-[0.9375rem] text-text-secondary">
        Atlas backs itself up every day you use it and keeps the last 7. Those live on this phone, so keep a copy somewhere else too: if the phone is lost or Atlas is uninstalled, they go with it.
      </p>
      <DailyCopy />
      <a href="/__device/backup" download className={`${buttonVariants({ size: "lg" })} w-full`}>Save a backup file</a>
      <RestoreBackup replacing />
      <p className="text-[0.8125rem] text-text-muted">The file holds everything, journals and photos included, and isn&apos;t locked with a password. Keep it private.</p>
    </Card>
  );
}

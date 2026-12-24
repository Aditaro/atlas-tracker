"use client";

import { ArchiveRestore } from "lucide-react";
import { useEffect, useState } from "react";
import { RestoreBackup } from "@/components/settings/restore-backup";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { LOCALE } from "@/lib/dates";

type Backup = { name: string; bytes: number };
const when = (name: string) => {
  const m = name.match(/^atlas-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)/);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : name;
};

export function DeviceBackupCard() {
  const [backups, setBackups] = useState<Backup[] | null>(null);
  useEffect(() => { fetch("/__device/backups").then((r) => r.json()).then((b) => setBackups(b.backups)).catch(() => setBackups([])); }, []);
  return (
    <Card className="mt-4 space-y-4">
      <CardHeader title="Backups" icon={ArchiveRestore} />
      <p className="text-sm text-text-secondary">
        Atlas backs itself up every day you use it and keeps the last 7{backups?.length ? `. Latest: ${when(backups[0].name)}` : ""}. Those live on this phone, so save a copy somewhere else too: if the phone is lost or Atlas is uninstalled, they go with it.
      </p>
      <a href="/__device/backup" download className={`${buttonVariants({ variant: "primary", size: "lg" })} w-full`}>Save a backup file</a>
      <RestoreBackup replacing />
      <p className="text-xs text-text-muted">The file holds everything, journals and photos included, and isn&apos;t locked with a password. Keep it private.</p>
    </Card>
  );
}

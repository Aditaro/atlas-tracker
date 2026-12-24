"use client";

import { useEffect, useState } from "react";
import { quietRequest } from "@/lib/api-client";

type Backup = { name: string; bytes: number };

/** The backups kept on this phone, newest first. Null until the phone has answered. */
export function useDeviceBackups() {
  const [backups, setBackups] = useState<Backup[] | null>(null);
  useEffect(() => { void quietRequest("/__device/backups", "GET").then((r) => setBackups(r.body?.backups ?? [])); }, []);
  return backups;
}

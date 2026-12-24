import { addDays, type DateString } from "@/lib/dates";

export const STORAGE_DAYS = [7, 14, 30, 90, 0] as const;

export const STORAGE_KINDS = {
  tasks: "Tasks",
  goals: "Goals",
  challenges: "Challenges",
  ideas: "Ideas",
  habits: "Habits",
} as const;

export type StorageKind = keyof typeof STORAGE_KINDS;

/** The first civil date still shown; anything finished earlier is in storage. */
export function storageCutoff(today: DateString, days: number): DateString | null {
  return days === 0 ? null : addDays(today, -(days - 1));
}

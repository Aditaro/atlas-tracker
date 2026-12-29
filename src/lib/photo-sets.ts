import type { DateString } from "./dates";
import { dayStreak } from "./day-streak";

export type DailyPhoto = { id: string; fileId: string; date: DateString; caption: string | null; series: string | null; /** Miscellaneous: in no set. */ candid: boolean };

/** What photos saved without a set's name are kept under. The unique index in 0043_photo_sets.sql says the same. */
export const EVERYDAY = "Everyday";
export const setName = (series: string | null | undefined) => series?.trim() || EVERYDAY;
const key = (series: string | null | undefined) => setName(series).toLowerCase();
export const sameSet = (a: string | null | undefined, b: string | null | undefined) => key(a) === key(b);

/** Two photos with the same place can't both be kept: a set has one a day. Any other photo has a place of its own. */
export const photoPlace = (p: { id: string; date?: string; series?: string | null; candid?: boolean }) => (p.candid || !p.date ? p.id : `${p.date} ${key(p.series)}`);

/** The photos of each set, sets by name. Give the photos newest first; they stay that way. */
export function photoSets<T extends { date: DateString; series: string | null; candid: boolean }>(photos: T[], today: DateString) {
  const sets = new Map<string, T[]>();
  for (const p of photos) if (!p.candid) sets.set(key(p.series), [...(sets.get(key(p.series)) ?? []), p]);
  return [...sets.values()]
    .map((all) => ({ name: setName(all[0].series), photos: all, run: dayStreak(all.map((p) => p.date), today), hasToday: all.some((p) => p.date === today) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

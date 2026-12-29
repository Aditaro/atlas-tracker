import { parseRoutine } from "@/lib/fitness/routine-text";

/** What a routine holds, in one short line: "Bench press, Dips and 3 more". Notes and set counts stay inside it. */
export function routineWords(text: string, room = 40): string {
  const lines = parseRoutine(text), sets = lines.filter((l) => l.sets);
  const names = (sets.length ? sets : lines).map((l) => l.name.replace(/\s*\(.*\)$/, ""));
  const shown = names.filter((_, i) => i === 0 || names.slice(0, i + 1).join(", ").length <= room), rest = names.length - shown.length;
  const all = rest ? [...shown, `${rest} more`] : shown;
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}

/** What twelve weeks of lifting found, about the bar the chart opens on. Null when there is nothing to compare. */
export function heaviestWeek(weeks: readonly { volumeKg: number }[]): string | null {
  const lifted = weeks.filter((w) => w.volumeKg > 0);
  if (lifted.length === 0) return null;
  if (lifted.length === 1) return `One week of lifting in the last ${weeks.length} weeks`;
  const most = Math.max(...weeks.map((w) => w.volumeKg)), ago = weeks.length - 1 - weeks.findIndex((w) => w.volumeKg === most);
  return ago === 0 ? `This is your heaviest week in ${weeks.length}` : `Your heaviest week was ${ago === 1 ? "last week" : `${ago} weeks ago`}`;
}

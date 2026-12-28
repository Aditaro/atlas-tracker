type Photo = { id: string; date?: string };
/** A photo saved a moment ago: its row, and its picture still in memory. `arrived` once the server's list has it. */
export type Saved<T> = { row: T; src: string; arrived: boolean };

/**
 * The server's photos with the just-saved ones in their place, never twice. Where photos have a day there is one a day,
 * so a new one stands in for that day's old one, newest day first; without days a new one goes last.
 */
export function withJustSaved<T extends Photo>(photos: T[], saved: Saved<T>[]): (T & { src?: string; waiting: boolean })[] {
  const waiting = saved.filter((s) => !s.arrived && !photos.some((p) => p.id === s.row.id)).map((s) => s.row);
  const taken = new Set(waiting.flatMap((w) => w.date ?? []));
  return [...photos.filter((p) => !p.date || !taken.has(p.date)), ...waiting]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .map((p) => ({ ...p, src: saved.find((s) => s.row.id === p.id)?.src, waiting: waiting.includes(p) }));
}

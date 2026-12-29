import { photoPlace } from "./photo-sets";

type Photo = { id: string; date?: string; series?: string | null; candid?: boolean };
/** A photo saved a moment ago: its row, and its picture still in memory. `arrived` once the server's list has it. */
export type Saved<T> = { row: T; src: string; arrived: boolean };

/**
 * The server's photos with the just-saved ones in their place, never twice. Where photos have a day a new one stands in
 * for its set's old one that day, newest first; without days a new one goes last.
 */
export function withJustSaved<T extends Photo>(photos: T[], saved: Saved<T>[]): (T & { src?: string; waiting: boolean })[] {
  const waiting = saved.filter((s) => !s.arrived && !photos.some((p) => p.id === s.row.id)).map((s) => s.row);
  const taken = new Set(waiting.map(photoPlace));
  const rest = photos.filter((p) => !taken.has(photoPlace(p)));
  return (waiting[0]?.date ? [...[...waiting].reverse(), ...rest] : [...rest, ...waiting])
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .map((p) => ({ ...p, src: saved.find((s) => s.row.id === p.id)?.src, waiting: waiting.includes(p) }));
}

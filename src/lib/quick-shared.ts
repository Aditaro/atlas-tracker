import { z } from "zod";
import { MODULES, type ModuleKey } from "@/config/modules";

/** The parts of the sheet behind the plus, in the order they start out. */
export const QUICK_PARTS = { habits: "Habits", challenges: "Challenges", tasks: "Tasks", goals: "Goals", measures: "Measures", macros: "Food totals", money: "Money", capture: "On your mind" } as const;
export type QuickPart = keyof typeof QUICK_PARTS;
const PARTS = Object.keys(QUICK_PARTS) as QuickPart[];

/** Your order first, then anything it doesn't mention, so a part added in an update still shows up. */
export function partOrder(saved: readonly string[]): QuickPart[] {
  const known = saved.filter((k): k is QuickPart => k in QUICK_PARTS);
  return [...new Set([...known, ...PARTS])];
}

/** `list` with `key` one place up or down, counting only the parts in `among`: the others aren't on screen. */
export function movePart(list: readonly QuickPart[], key: QuickPart, by: -1 | 1, among: readonly QuickPart[]): QuickPart[] {
  const other = among[among.indexOf(key) + by];
  return other ? list.map((k) => (k === key ? other : k === other ? key : k)) : [...list];
}

export const quickSettingsSchema = z.object({
  hidden: z.array(z.string().regex(/^[a-z]+(:[0-9a-f-]{36})?$/)).max(500),
  order: z.array(z.enum(PARTS)).max(PARTS.length),
  links: z.array(z.enum(Object.keys(MODULES) as ModuleKey[])).max(Object.keys(MODULES).length),
}).partial();
export type QuickSettings = z.infer<typeof quickSettingsSchema>;

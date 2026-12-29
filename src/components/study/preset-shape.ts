import type { StudyPreset } from "@/lib/queries/study";

/** A timer mode in words: "25 min, 5 min breaks, 4 cycles". */
export const presetShape = ({ focusSeconds, shortBreakSeconds, plannedFocusBlocks: cycles }: Pick<StudyPreset, "focusSeconds" | "shortBreakSeconds" | "plannedFocusBlocks">) =>
  focusSeconds === null ? "Open-ended Flow" : [`${Math.round(focusSeconds / 60)} min`, shortBreakSeconds && `${Math.round(shortBreakSeconds / 60)} min breaks`, `${cycles} cycle${cycles === 1 ? "" : "s"}`].filter(Boolean).join(", ");

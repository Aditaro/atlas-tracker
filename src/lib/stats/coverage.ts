import { FAMILIES, FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import type { SpineDay } from "@/lib/spine";

export type AreaCoverage = {
  family: FamilyKey;
  label: string;
  daysTracked: number;
  entries: number;
};

/** Coverage, not a score: all six life areas remain visible even when empty. */
export function areaCoverage(days: SpineDay[]): AreaCoverage[] {
  return FAMILY_ORDER.map((family) => {
    const segments = days.flatMap((day) =>
      day.segments.filter((segment) => segment.family === family),
    );
    return {
      family,
      label: FAMILIES[family].label,
      daysTracked: segments.length,
      entries: segments.reduce((total, segment) => total + segment.value, 0),
    };
  });
}

import { FAMILIES, type FamilyKey } from "@/config/modules";

/**
 * Shapes and helpers for the day spine.
 *
 * These live outside the component because the SERVER builds spine data (it
 * comes straight out of the calendar_items view) while the component that
 * draws it is a client component. A pure function exported from a "use client"
 * module can't be called during server rendering.
 *
 * The spine is keyed by FAMILY, not by module: "Mind" lights up whether you
 * read, journalled or took a note, which answers "did I do anything for my
 * mind today". A per-module row never answered a question anyone asks.
 */

export type SpineSegment = {
  family: FamilyKey;
  /** Relative weight within the day. Any positive scale; normalised at render. */
  value: number;
  /** What to name it in the legend, e.g. "2 entries". */
  label: string;
};

export type SpineDay = {
  /** YYYY-MM-DD */
  date: string;
  segments: SpineSegment[];
};

/** Reads "3 Body" rather than a bare count. */
export function segmentLabel(family: FamilyKey, count: number): string {
  return `${count} ${FAMILIES[family].label.toLowerCase()}`;
}

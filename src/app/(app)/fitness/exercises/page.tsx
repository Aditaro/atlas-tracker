import Link from "next/link";
import { Search } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { EmptyState } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { Row, Rows } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import {
  getBodyPartOptions,
  getEquipmentOptions,
  getExercises,
} from "@/lib/queries/fitness";

export const metadata = { title: "Exercises" };

const LIMIT = 60;

/** Rebuild the query string with one key changed, or removed when falsy. */
function withParam(
  current: { search?: string; bodyPart?: string; equipment?: string },
  key: "search" | "bodyPart" | "equipment",
  value: string | undefined,
): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, [key]: value })) {
    if (v) next.set(k, v);
  }
  const query = next.toString();
  return query ? `/fitness/exercises?${query}` : "/fitness/exercises";
}

export default async function ExerciseLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" && value ? value : undefined;
  };

  const filters = {
    search: one("search"),
    bodyPart: one("bodyPart"),
    equipment: one("equipment"),
  };

  const user = await requireUser();
  const [rows, equipment, bodyParts] = await Promise.all([
    getExercises(user.id, { ...filters, limit: LIMIT }),
    // Equipment options come from the CURRENT filter, so every chip on screen
    // has results behind it.
    getEquipmentOptions(user.id, {
      search: filters.search,
      bodyPart: filters.bodyPart,
    }),
    getBodyPartOptions(user.id),
  ]);

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title="Exercises"
        back={{ href: "/fitness", label: "Fitness" }}
      />

      {/* A plain GET form: searching works before any JavaScript has run. */}
      <form method="get" className="mt-3">
        {filters.bodyPart ? (
          <input type="hidden" name="bodyPart" value={filters.bodyPart} />
        ) : null}
        {filters.equipment ? (
          <input type="hidden" name="equipment" value={filters.equipment} />
        ) : null}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            name="search"
            defaultValue={filters.search ?? ""}
            placeholder="Search 1,300 exercises"
            aria-label="Search exercises"
            className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-base placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
        </div>
      </form>

      <ChipRow
        label="Body part"
        options={bodyParts.map((b) => ({ value: b.bodyPart, count: b.count }))}
        selected={filters.bodyPart}
        href={(value) => withParam(filters, "bodyPart", value)}
      />
      <ChipRow
        label="Equipment"
        options={equipment.map((e) => ({ value: e.equipment, count: e.count }))}
        selected={filters.equipment}
        href={(value) => withParam(filters, "equipment", value)}
      />

      {!filters.search && !filters.bodyPart && !filters.equipment ? (
        <p className="mt-4 text-sm text-text-muted">
          Training history in another app?{" "}
          <Link href="/fitness/import" className="underline underline-offset-4">
            Import it from a CSV
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState icon={MODULES.fitness.icon} family="body" message="Nothing matches. Try a shorter search, or clear a filter." />
      ) : (
        <>
          <div className="mt-3">
            <Rows>
              {rows.map((e) => <Row key={e.id} href={`/fitness/exercises/${e.id}`} title={e.name} detail={<span className="block truncate first-letter:uppercase">{[e.targetMuscle, e.equipment].filter(Boolean).join(", ")}</span>} end={e.isCustom ? <span className="text-xs font-normal text-text-muted">Yours</span> : null} />)}
            </Rows>
          </div>
          {rows.length === LIMIT ? (
            <p className="mt-3 text-[0.8125rem] text-text-muted">
              Showing the first {LIMIT}. Narrow the search to see more.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function ChipRow({
  label,
  options,
  selected,
  href,
}: {
  label: string;
  options: { value: string; count: number }[];
  selected: string | undefined;
  href: (value: string | undefined) => string;
}) {
  if (options.length === 0) return null;
  return (
    <nav aria-label={label} className="mt-3">
      <p aria-hidden className="mb-1.5 text-[0.8125rem] text-text-muted">{label}</p>
      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2">
          <Link href={href(undefined)} aria-current={selected ? undefined : "true"} className={chip(!selected)}>All</Link>
          {options.map(({ value, count }) => (
            <Link key={value} href={href(value === selected ? undefined : value)} aria-current={value === selected ? "true" : undefined} className={`${chip(value === selected)} whitespace-nowrap`}>
              <span className="first-letter:uppercase">{value}</span><span className="text-xs text-text-muted">{count}</span>
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

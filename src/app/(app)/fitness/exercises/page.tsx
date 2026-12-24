import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  getBodyPartOptions,
  getEquipmentOptions,
  getExercises,
  type ExerciseRow,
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
            className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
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
        <p className="mt-4 text-center text-xs text-text-muted">
          Training history in another app?{" "}
          <Link href="/fitness/import" className="underline">
            Import it from a CSV
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <Card className="mt-4">
          <EmptyState message="Nothing matches. Try a shorter search, or clear a filter." />
        </Card>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {rows.map((exercise) => (
              <ExerciseRowItem key={exercise.id} exercise={exercise} />
            ))}
          </ul>
          {rows.length === LIMIT ? (
            <p className="mt-3 text-center text-xs text-text-muted">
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
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] text-text-muted">
        {label}
      </p>
      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2">
          <Chip href={href(undefined)} active={!selected}>
            All
          </Chip>
          {options.map((option) => (
            <Chip
              key={option.value}
              href={href(option.value === selected ? undefined : option.value)}
              active={option.value === selected}
            >
              {option.value}
              <span className="ml-1 text-text-muted">{option.count}</span>
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={`flex h-9 shrink-0 items-center rounded-full border px-3 text-xs whitespace-nowrap transition-colors ${
        active
          ? "border-transparent bg-text text-bg"
          : "border-border bg-surface text-text-secondary hover:bg-surface-2"
      }`}
    >
      {children}
    </Link>
  );
}

function ExerciseRowItem({ exercise }: { exercise: ExerciseRow }) {
  const detail = [exercise.targetMuscle, exercise.equipment]
    .filter(Boolean)
    .join(" · ");

  return (
    <li>
      <Link
        href={`/fitness/exercises/${exercise.id}`}
        className="flex items-center gap-3 rounded-card border border-border bg-surface p-3 transition-colors hover:bg-surface-2"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {exercise.name}
            {exercise.isCustom ? (
              <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-text-muted">
                Yours
              </span>
            ) : null}
          </span>
          {detail ? (
            <span className="block truncate text-xs text-text-muted">
              {detail}
            </span>
          ) : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-text-muted" />
      </Link>
    </li>
  );
}

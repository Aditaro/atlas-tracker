"use client";

import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";
import { useHomeParts } from "@/components/today/use-home-parts";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { HOME_PARTS, type HomePart } from "@/lib/home-parts";

/** Two lists: what is on Home, in order, and what could be. */
export function HomePartsForm({ saved }: { saved: string[] }) {
  const { on, off, failed, retry, add, remove, move, reset } = useHomeParts(saved);
  return (
    <div className="panels space-y-4">
      {failed ? <p role="alert" className="flex items-center justify-between gap-3 rounded-card bg-surface-2 px-4 py-2 text-[0.9375rem]">That change didn&apos;t save.<Button type="button" size="sm" onClick={retry}>Try again</Button></p> : null}
      <section aria-label="On Home">
        <CardHeader title="On Home" action={<Button type="button" size="sm" variant="ghost" onClick={reset} className="-mr-2">Put it back</Button>} />
        {on.length ? (
          <Rows className="-my-2">
            {on.map((part, i) => (
              <Part key={part} part={part}>
                <Button type="button" size="icon" variant="ghost" aria-label={`Move ${HOME_PARTS[part].name} up`} disabled={i === 0} onClick={() => move(part, -1)}><ChevronUp className="size-5" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={`Move ${HOME_PARTS[part].name} down`} disabled={i === on.length - 1} onClick={() => move(part, 1)}><ChevronDown className="size-5" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={`Take ${HOME_PARTS[part].name} off Home`} onClick={() => remove(part)}><Minus className="size-5" /></Button>
              </Part>
            ))}
          </Rows>
        ) : <p className="text-[0.9375rem] text-text-secondary">Only the greeting. Add something from below.</p>}
      </section>
      {off.length ? (
        <section aria-label="Add to Home">
          <CardHeader title="Add to Home" />
          <Rows className="-my-2">
            {off.map((part) => <Part key={part} part={part}><Button type="button" size="icon" aria-label={`Add ${HOME_PARTS[part].name} to Home`} onClick={() => add(part)}><Plus className="size-5" /></Button></Part>)}
          </Rows>
        </section>
      ) : null}
    </div>
  );
}

function Part({ part, children }: { part: HomePart; children: React.ReactNode }) {
  return (
    <li className="flex min-h-16 items-center py-2">
      <span className="min-w-0 flex-1 pr-2">
        <span className="block text-[0.9375rem] font-medium">{HOME_PARTS[part].name}</span>
        <span className="block text-[0.8125rem] text-pretty text-text-muted">{HOME_PARTS[part].about}</span>
      </span>
      {children}
    </li>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { Suggest } from "@/components/ui/suggest";
import { useAct } from "@/components/ui/use-act";

/** One tag for a whole list of purchases, so old spending doesn't need opening one by one. */
export function TagThese({ ids, ideas }: { ids: string[]; ideas: string[] }) {
  const { act, error, pending } = useAct();
  const [tags, setTags] = useState("");
  return (
    <form className="mt-3 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); void act("/api/finance/transactions/tags", "POST", { ids, tags }, () => setTags("")); }}>
      <label className="text-sm text-text-secondary">Add a tag to {ids.length === 1 ? "this one" : `all ${ids.length}`}
        <span className="flex gap-2">
          <input className={INPUT_CLASS} value={tags} onChange={(e) => setTags(e.target.value)} required maxLength={400} autoCapitalize="none" placeholder="food" />
          <Button type="submit" className="mt-1 h-11" disabled={pending}>{pending ? "Adding…" : "Add"}</Button>
        </span>
      </label>
      <Suggest label="Tags you've used" items={ideas} value={tags} onPick={setTags} />
      <FormError error={error} />
    </form>
  );
}

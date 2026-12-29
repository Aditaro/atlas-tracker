"use client";

import { useFight } from "@/components/story/use-fight";
import type { Moves } from "@/components/story/moves";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";
import type { StoryId } from "@/lib/story/types";

/** Keeps a drawn scene breathing. */
export function Living({ moves, children }: { moves: Moves | null; children: React.ReactNode }) {
  const { box } = useFight({ moves });
  return <span ref={box} className="block">{children}</span>;
}

/** The boss with nothing left: tap to watch it fall, then read what comes after. */
export function LastBlow({ moves, story, step, children }: { moves: Moves; story: StoryId; step: number; children: React.ReactNode }) {
  const { box, finish, falling, getUp } = useFight({ moves });
  const { act, error, pending } = useAct();
  async function press() {
    await finish();
    let saved = false;
    await act("/api/story", "POST", { action: "win", story, step }, () => { saved = true; }, undefined, false);
    if (!saved) getUp();
  }
  return (
    <>
      <span ref={box} className={`block ${falling ? "felled" : ""}`}>{children}</span>
      <Button type="button" variant="primary" size="lg" className="mt-4 w-full" disabled={pending || falling} onClick={() => void press()}>Land the last blow</Button>
      <FormError error={error} />
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { Button, type ButtonProps } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { FormError } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";

/** One tap, one request: optionally asks first, can't be sent twice, and says so if it fails. `goTo` is for when the page you are on goes with it. */
export function ActButton({ url, method, body, ask, goTo, children, ...props }: { url: string; method: string; body?: unknown; ask?: string; goTo?: string; children: string } & Pick<ButtonProps, "aria-label" | "variant">) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  async function press() {
    if (ask && !(await confirmFirst(ask, children))) return;
    void act(url, method, body, goTo ? () => router.push(goTo) : undefined);
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={press} {...props}>{pending ? "Working…" : children}</Button>
      <FormError error={error} />
    </span>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";

/** One tap, one request: optionally asks first, can't be sent twice, and says so if it fails. `goTo` is for when the page you are on goes with it. */
export function ActButton({ url, method, body, ask, goTo, children, ...props }: { url: string; method: string; body?: unknown; ask?: string; goTo?: string } & Pick<ButtonProps, "aria-label" | "children" | "variant">) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const send = () => void act(url, method, body, goTo ? () => router.push(goTo) : undefined);
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={ask}>
        <span className="text-text-secondary">{ask}</span>
        <Button type="button" size="sm" variant="danger" autoFocus disabled={pending} onClick={() => { setAsking(false); send(); }}>{children}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>Keep</Button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => (ask ? setAsking(true) : send())} {...props}>{pending ? "Working…" : children}</Button>
      <FormError error={error} />
    </span>
  );
}

"use client";

import { Copy } from "lucide-react";
import { useCopy } from "@/components/settings/use-copy";
import { Button } from "@/components/ui/button";

export function CopyButton({ text, children }: { text: string; children: string }) {
  const copy = useCopy();
  return <Button type="button" size="sm" onClick={() => copy(text)}><Copy className="size-4" aria-hidden />{children}</Button>;
}

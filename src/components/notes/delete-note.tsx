"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DeleteNote({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setPending(true);
    const response = await fetch(`/api/notes/${id}`, { method: "DELETE" }).catch(() => null);
    if (response?.ok) { router.push("/notes"); router.refresh(); return; }
    setError("That didn't delete. Check your connection.");
    setPending(false);
  }
  if (!confirming) return <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}><Trash2 className="size-4" />Archive</Button>;
  return <div className="mt-6 rounded-card border border-border bg-surface p-4"><p className="text-sm">Archive this note? It will disappear from normal searches but its history remains recoverable.</p>{error ? <p role="alert" className="mt-2 text-sm text-critical">{error}</p> : null}<div className="mt-3 flex gap-2"><Button variant="danger" size="sm" onClick={remove} disabled={pending}>{pending ? "Archiving…" : "Archive"}</Button><Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Keep it</Button></div></div>;
}

"use client";

import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, type ButtonProps } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { FormError } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";

// Named, because a page on the server can't hand over the picture itself.
const ICONS = { delete: Trash2, archive: Archive, restore: ArchiveRestore };
/** What the toast says, where "Saved" or "Deleted" would be the wrong word. */
const SAID: Record<string, string> = { Archive: "Archived", Restore: "Restored", Pause: "Paused", Resume: "Back on", Remove: "Removed", Undo: "Undone", "Close this account": "Closed", "Reopen this account": "Reopened" };

/**
 * One tap, one request: optionally asks first, can't be sent twice, and says so if it fails.
 * `goTo` is for when the page you are on goes with it. `icon` shows a picture in place of the words, which become its label.
 * When it deletes, `ask` names the thing and `preview` shows the start of what's in it.
 */
export function ActButton({ url, method, body, ask, preview, goTo, icon, said, children, ...props }: { url: string; method: string; body?: unknown; ask?: string; preview?: string | null; goTo?: string; icon?: keyof typeof ICONS; said?: string | false; children: string } & Pick<ButtonProps, "aria-label" | "variant">) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const Icon = icon && ICONS[icon];
  async function press() {
    if (ask && !(await confirmFirst(ask, children, preview))) return;
    void act(url, method, body, goTo ? () => router.push(goTo) : undefined, undefined, said ?? SAID[children]);
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size={Icon ? "icon" : "sm"} variant="ghost" className={icon === "delete" ? "hover:text-critical" : undefined} disabled={pending} onClick={press} {...(Icon ? { "aria-label": children, title: children } : null)} {...props}>
        {Icon ? <Icon className="size-[1.125rem]" aria-hidden /> : pending ? "Working…" : children}
      </Button>
      {/* As an icon there is no room beside it, and the toast has said it. */}
      {Icon ? null : <FormError error={error} />}
    </span>
  );
}

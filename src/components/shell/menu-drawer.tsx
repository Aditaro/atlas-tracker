"use client";

import { CircleUserRound, X } from "lucide-react";

const ID = "menu";
const drawer = () => document.getElementById(ID) as HTMLDialogElement | null;
/** Opens with the page you're on in view, however far down the list it is. */
const open = () => { drawer()?.showModal(); drawer()?.querySelector("[aria-current]")?.scrollIntoView({ block: "center" }); };

/** The profile icon on a phone. It sits on every main page and opens the sidebar. */
export function MenuButton() {
  return (
    <button type="button" aria-label="Open the menu" aria-haspopup="dialog" onClick={open} className="press -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-text-secondary hover:bg-surface-2 hover:text-text lg:hidden">
      <CircleUserRound className="size-6" aria-hidden />
    </button>
  );
}

/** The sidebar, slid in over the page. A native dialog brings the back gesture, Escape and focus handling with it. */
export function MenuDrawer({ children }: { children: React.ReactNode }) {
  return (
    <dialog
      id={ID}
      aria-label="Menu"
      // Tapping beside it, or following a link, puts it away.
      onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest("a")) e.currentTarget.close(); }}
      className="drawer-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-80 max-w-[85vw] bg-surface text-text backdrop:bg-black/50 lg:hidden"
    >
      <div className="flex h-full flex-col" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {children}
        <button type="button" onClick={() => drawer()?.close()} aria-label="Close" className="absolute right-2 bottom-[calc(env(safe-area-inset-bottom)+0.625rem)] grid size-11 place-items-center rounded-full text-text-muted hover:bg-surface-2"><X className="size-5" aria-hidden /></button>
      </div>
    </dialog>
  );
}

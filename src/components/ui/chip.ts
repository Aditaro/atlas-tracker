/** A pill you tap to choose. A plain module, so pages on the server can use it too. */
export const chip = (on: boolean) => `press inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface text-text-secondary"}`;

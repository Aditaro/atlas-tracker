/** Unsaved text kept on this device, so closing the app mid-sentence loses nothing. Kept per person (see useDraft), until it is saved or discarded. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type Draft<T> = { id: string; values: T; /** What the form held before editing. */ base: string };

const PREFIX = "atlas-draft:";

export function saveDraft<T>(store: Store, key: string, draft: Draft<T>) {
  try {
    // Back to where it started: nothing worth keeping.
    if (JSON.stringify(draft.values) === draft.base) store.removeItem(PREFIX + key);
    else store.setItem(PREFIX + key, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the form still works, it just isn't backed up.
  }
}

export function readDraft<T>(store: Store, key: string): Draft<T> | null {
  try {
    const d = JSON.parse(store.getItem(PREFIX + key) ?? "null");
    return d && typeof d.id === "string" && typeof d.base === "string" && d.values && typeof d.values === "object" ? d : null;
  } catch {
    return null;
  }
}

export function clearDraft(store: Store, key: string) {
  try { store.removeItem(PREFIX + key); } catch { /* nothing to clear */ }
}

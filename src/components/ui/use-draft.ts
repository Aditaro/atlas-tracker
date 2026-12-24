"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { clearDraft, readDraft, saveDraft } from "@/lib/draft";
import { newId } from "@/lib/ids";

/** Whose drafts these are, so nobody else signing in on this browser is shown them. */
export const DraftOwner = createContext("");

/** Form state that survives the app closing mid-sentence. `id` is kept with the draft so a retried save lands on one record. */
export function useDraft<T>(name: string, initial: T, existingId?: string) {
  const key = `${useContext(DraftOwner)}:${name}`;
  const [values, setValues] = useState(initial);
  const [id, setId] = useState(() => existingId ?? newId());
  const [start] = useState(initial);
  const [base] = useState(() => JSON.stringify(initial));
  const [restored, setRestored] = useState<"" | "same" | "changed">("");
  const loaded = useRef(false);

  // Restore first, and only then start recording edits, so an old draft is never overwritten unseen.
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      const draft = readDraft<T>(localStorage, key);
      if (draft) {
        /* eslint-disable react-hooks/set-state-in-effect -- device storage can only be read after hydration */
        setValues(draft.values);
        setId(draft.id);
        setRestored(draft.base === base ? "same" : "changed");
        /* eslint-enable react-hooks/set-state-in-effect */
        return;
      }
    }
    saveDraft(localStorage, key, { id, values, base });
  }, [values, id, base, key]);

  return {
    id, values, setValues, restored,
    clear: () => clearDraft(localStorage, key),
    discard: () => { setValues(start); setId(existingId ?? newId()); setRestored(""); },
  };
}

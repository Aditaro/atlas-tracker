"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { quietRequest } from "@/lib/api-client";
import { homeParts, homeSaved, type HomePart } from "@/lib/home-parts";

/** The parts of Home as you arrange them. Each change shows at once and saves behind you, one at a time, the newest last. */
export function useHomeParts(saved: readonly string[]) {
  const router = useRouter();
  const [parts, setParts] = useState(() => homeParts(saved));
  const [failed, setFailed] = useState(false);
  const want = useRef<string[] | null>(null), saving = useRef(false);

  async function save() {
    if (saving.current) return;
    saving.current = true;
    while (want.current) {
      const sent = want.current;
      const { ok } = await quietRequest("/api/home", "PUT", { parts: sent });
      if (!ok) { setFailed(true); break; }
      setFailed(false);
      if (want.current === sent) want.current = null;
    }
    saving.current = false;
    router.refresh(); // so going back to Home shows the new one, not the page it remembers
  }
  function put(list: string[]) {
    setParts(homeParts(list));
    want.current = list;
    void save();
  }
  return {
    ...parts, failed, retry: save,
    add: (part: HomePart) => put(homeSaved([...parts.on, part])),
    remove: (part: HomePart) => put(homeSaved(parts.on.filter((k) => k !== part))),
    move: (part: HomePart, by: -1 | 1) => {
      const list = [...parts.on], at = list.indexOf(part), other = list[at + by];
      if (!other) return;
      list[at + by] = part; list[at] = other;
      put(homeSaved(list));
    },
    reset: () => put([]),
  };
}

/** Saves one thing at a time and always ends on the newest value, so quick changes can't overlap, get lost or be stored twice. */
export function autosave<T>(send: (value: T) => Promise<boolean>, waitMs = 1000) {
  let next: { value: T } | null = null, busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Save what is waiting now. True or false says how the last one went; null means there was nothing to do. */
  async function flush(): Promise<boolean | null> {
    clearTimeout(timer);
    if (busy || !next) return null;
    busy = true;
    let ok = true;
    try {
      while (next) { const { value }: { value: T } = next; next = null; ok = await send(value); }
    } finally { busy = false; }
    return ok;
  }

  return {
    flush,
    /** `later` waits for a pause, for a keyboard that changes the value at every key. */
    set(value: T, later: boolean) {
      next = { value };
      clearTimeout(timer);
      if (later) timer = setTimeout(flush, waitMs); else void flush();
    },
    /** Forget what hasn't been sent, such as a time that was half erased. */
    drop() { next = null; clearTimeout(timer); },
  };
}

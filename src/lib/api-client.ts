/** Told to anything open that shows a copy of what was just saved, such as the sheet behind the plus. */
export const SAVED_EVENT = "atlas:saved";
export const announceSaved = () => window.dispatchEvent(new Event(SAVED_EVENT));

/** One JSON request from the browser. Never throws: a network failure is `{ ok: false, status: 0 }`. */
export async function jsonRequest(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (res?.ok && method !== "GET") announceSaved();
  return { ok: !!res?.ok, status: res?.status ?? 0, body: res ? await res.json().catch(() => null) : null };
}

/** Send a file. A dropped connection is retried once with the same `id`, which the server recognises, so it can't store it twice. */
export async function uploadForm(url: string, body: FormData) {
  const send = () => fetch(url, { method: "POST", body }).catch(() => null);
  const res = (await send()) ?? (await send());
  return { ok: !!res?.ok, error: res && !res.ok ? ((await res.json().catch(() => null))?.error as string | undefined) : undefined };
}

/** Told to anything open that shows a copy of what was just saved, such as the sheet behind the plus. */
export const SAVED_EVENT = "atlas:saved";
export const announceSaved = (url?: string) => window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: url }));

/**
 * The one way the screens reach the server. Components never call `fetch`: state hooks (`use-*.ts`) call these,
 * and `npm run architecture:check` keeps it that way.
 */

/** A line that shows for a moment at the bottom of whatever screen you are on. `ToastHost` draws it. */
export const TOAST_EVENT = "atlas:toast";
export type Toast = { text: string; bad: boolean };
export const toast = (text: string, bad = false) => window.dispatchEvent(new CustomEvent<Toast>(TOAST_EVENT, { detail: { text, bad } }));

type Reply = { ok: boolean; status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any -- each caller knows its own answer

/**
 * For requests that save nothing a screen shows: signing in, checking on a timer, and the phone's own /__device addresses.
 * Announces nothing, and a read always asks the server afresh. A file is sent as it is; anything else goes as JSON.
 * Never throws: a network failure is `{ ok: false, status: 0 }`.
 */
export async function quietRequest(url: string, method: string, body?: unknown): Promise<Reply> {
  const json = body !== undefined && !(body instanceof Blob);
  const res = await fetch(url, {
    method,
    cache: method === "GET" ? "no-store" : undefined,
    headers: json ? { "content-type": "application/json" } : undefined,
    body: json ? JSON.stringify(body) : (body as Blob | undefined),
  }).catch(() => null);
  return { ok: !!res?.ok, status: res?.status ?? 0, body: res ? await res.json().catch(() => null) : null };
}

/**
 * One request from the browser. The same, and it tells the rest of the screen when something was saved, and you too.
 * `said` is what the toast says when it worked, if "Saved" or "Deleted" is wrong. Give `false` where the screen already
 * shows it, like a tick, or where more requests follow. A failure is always said.
 */
export async function jsonRequest(url: string, method: string, body?: unknown, said: string | false = method === "DELETE" ? "Deleted" : "Saved"): Promise<Reply> {
  const reply = await quietRequest(url, method, body);
  if (method === "GET") return reply;
  if (reply.ok) announceSaved(url);
  // A 409 is the server saying why not, such as an account that still has entries.
  if (!reply.ok) toast((reply.status === 409 && reply.body?.error) || (method === "DELETE" ? "That didn't delete" : "That didn't save"), true);
  else if (said) toast(said);
  return reply;
}

/** Read something as JSON, or throw with the server's own words. For `useQuery` and other reads that need the value. */
export async function getJson<T>(url: string): Promise<T> {
  const r = await quietRequest(url, "GET");
  if (!r.ok || r.body === null) throw new Error(r.body?.error ?? "Couldn't load that. Try again.");
  return r.body as T;
}

/** The same for a write whose reply is what the screen shows next, so an empty reply counts as a failure too. */
export async function writeJson<T>(url: string, method: string, body: unknown, failed: string, said?: string | false): Promise<T> {
  const r = await jsonRequest(url, method, body, said);
  if (!r.ok || r.body === null) throw new Error(r.body?.error ?? failed);
  return r.body as T;
}

/** Send a file. A dropped connection is retried once with the same `id`, which the server recognises, so it can't store it twice. */
export async function uploadForm(url: string, body: FormData) {
  const send = () => fetch(url, { method: "POST", body }).catch(() => null);
  const res = (await send()) ?? (await send());
  toast(res?.ok ? "Saved" : "That didn't save", !res?.ok);
  const reply = res ? await res.json().catch(() => null) : null;
  return { ok: !!res?.ok, error: res?.ok ? undefined : (reply?.error as string | undefined), body: reply };
}

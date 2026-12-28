"use client";

import { del, get, set } from "idb-keyval";
import { announceSaved } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import {
  habitLogKey,
  classifyHabitReplayStatus,
  replaceQueuedHabitLog,
  type QueuedHabitLog,
} from "@/lib/offline-outbox";

const STORE_KEY_PREFIX = "atlas.offline-habit-outbox.v2";
const LEGACY_STORE_KEY = "atlas.offline-habit-outbox.v1";
const CHANGED_EVENT = "atlas:offline-outbox-changed";

let pendingStorageOperation = Promise.resolve();
let legacyOutboxCleared = false;
const activeFlushes = new Map<string, Promise<FlushResult>>();
const habitOperations = new Map<string, Promise<unknown>>();

export type FlushResult = {
  delivered: number;
  discarded: number;
  remaining: number;
  requiresSignIn: boolean;
};

class HabitLogRequestError extends Error {
  constructor(readonly status: number) {
    super(`Could not save habit log (${status})`);
  }
}

function storeKey(userId: string) {
  return `${STORE_KEY_PREFIX}.${userId}`;
}

function notify() {
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

function withTabStorageLock<T>(operation: () => Promise<T>) {
  const result = pendingStorageOperation.then(operation, operation);
  pendingStorageOperation = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Chromium PWAs coordinate this across tabs with the Web Locks API. The
 * in-memory queue remains the conservative fallback for browsers without it.
 */
function withStorageLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks
      .request<Promise<T>>("atlas.offline-habit-outbox", operation)
      .then((result) => result);
  }
  return withTabStorageLock(operation);
}

/** Serializes direct saves and replay for one natural habit/day key. */
function withHabitOperation<T>(key: string, operation: () => Promise<T>) {
  const previous = habitOperations.get(key) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(operation);
  habitOperations.set(key, result);
  void result.finally(() => {
    if (habitOperations.get(key) === result) habitOperations.delete(key);
  }).catch(() => undefined);
  return result;
}

async function readEntries(userId: string): Promise<QueuedHabitLog[]> {
  // Version one was global. Do not migrate it across an account boundary.
  if (!legacyOutboxCleared) {
    await del(LEGACY_STORE_KEY);
    legacyOutboxCleared = true;
  }
  const stored = await get<QueuedHabitLog[]>(storeKey(userId));
  return Array.isArray(stored) ? stored : [];
}

async function writeEntries(userId: string, entries: QueuedHabitLog[]) {
  if (entries.length === 0) {
    await del(storeKey(userId));
  } else {
    await set(storeKey(userId), entries);
  }
}

export function getQueuedHabitLogCount(userId: string) {
  return readEntries(userId).then((entries) => entries.length);
}

export function onOfflineOutboxChange(listener: () => void) {
  window.addEventListener(CHANGED_EVENT, listener);
  return () => window.removeEventListener(CHANGED_EVENT, listener);
}

export async function enqueueHabitLog(userId: string, payload: QueuedHabitLog["payload"]) {
  const entry: QueuedHabitLog = {
    id: newId(),
    key: habitLogKey(payload.habitId, payload.date),
    kind: "habit-log",
    payload,
    createdAt: Date.now(),
  };

  const count = await withStorageLock(async () => {
    const next = replaceQueuedHabitLog(await readEntries(userId), entry);
    await writeEntries(userId, next);
    return next.length;
  });
  notify();
  return count;
}

async function removeQueuedHabitLog(userId: string, key: string) {
  const removed = await withStorageLock(async () => {
    const current = await readEntries(userId);
    const next = current.filter((item) => item.key !== key);
    await writeEntries(userId, next);
    return current.length !== next.length;
  });
  if (removed) notify();
}

async function sendHabitLog<T>(payload: QueuedHabitLog["payload"]): Promise<T> {
  const response = await fetch("/api/habits/log", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new HabitLogRequestError(response.status);
  announceSaved(); // a ticked habit's reminder goes quiet on the phone
  return response.json() as Promise<T>;
}

/**
 * Saves immediately when possible. A failed fetch is queued with the same
 * generated log ID; a validation/auth response stays an error and rolls the
 * optimistic UI back. Direct saves and replay share the per-habit/day lock.
 */
export function saveHabitLog<T>(userId: string, payload: QueuedHabitLog["payload"]): Promise<
  { kind: "saved"; payload: T } | { kind: "queued"; queued: number }
> {
  const key = habitLogKey(payload.habitId, payload.date);
  return withHabitOperation(`${userId}:${key}`, async () => {
    try {
      const saved = await sendHabitLog<T>(payload);
      await removeQueuedHabitLog(userId, key);
      return { kind: "saved", payload: saved };
    } catch (error) {
      // Fetch rejects with TypeError when no HTTP response exists. A received
      // non-OK response above becomes Error and must remain visible to the user.
      if (!(error instanceof TypeError)) throw error;
      return { kind: "queued", queued: await enqueueHabitLog(userId, payload) };
    }
  });
}

async function removeEntry(userId: string, id: string) {
  return withStorageLock(async () => {
    const current = await readEntries(userId);
    const next = current.filter((item) => item.id !== id);
    await writeEntries(userId, next);
    return current.length !== next.length;
  });
}

async function flushEntries(userId: string): Promise<FlushResult> {
  let delivered = 0;
  let discarded = 0;
  let requiresSignIn = false;
  const entries = await readEntries(userId);

  for (const candidate of entries) {
    const outcome = await withHabitOperation(`${userId}:${candidate.key}`, async () => {
      const current = (await readEntries(userId)).find((item) => item.id === candidate.id);
      // A direct save or newer queued tap superseded this snapshot while it
      // waited. Never send stale intent after a newer tap.
      if (!current) return "skip" as const;

      try {
        await sendHabitLog(current.payload);
      } catch (error) {
        // A network failure or a transient server failure is safe to retry.
        if (error instanceof TypeError || (error instanceof HabitLogRequestError && classifyHabitReplayStatus(error.status) === "retry")) {
          return "stop" as const;
        }
        // Invalid, deleted or other-account records will never succeed; they
        // must not block later deliberate changes in this queue.
        await removeEntry(userId, current.id);
        if (error instanceof HabitLogRequestError && classifyHabitReplayStatus(error.status) === "reauth") {
          return "auth" as const;
        }
        return "discarded" as const;
      }

      const removed = await removeEntry(userId, current.id);
      return removed ? ("delivered" as const) : ("skip" as const);
    });
    if (outcome === "stop") break;
    if (outcome === "delivered") delivered += 1;
    if (outcome === "discarded") discarded += 1;
    if (outcome === "auth") {
      discarded += 1;
      requiresSignIn = true;
      break;
    }
  }

  const remaining = await getQueuedHabitLogCount(userId);
  if (delivered > 0 || discarded > 0) notify();
  return { delivered, discarded, remaining, requiresSignIn };
}

/** Flushes in order; duplicate browser events share one sequence per user. */
export function flushQueuedHabitLogs(userId: string) {
  const active = activeFlushes.get(userId);
  if (active) return active;
  const flush = flushEntries(userId).finally(() => {
    activeFlushes.delete(userId);
  });
  activeFlushes.set(userId, flush);
  return flush;
}

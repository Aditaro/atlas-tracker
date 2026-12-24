/**
 * Client-generated identifiers.
 *
 * The first replay-safety rule from the plan: clients mint record IDs (UUIDv7)
 * rather than waiting for the database. A future outbox will pair those IDs
 * with a server-enforced operation identifier; do not assume a request header
 * is idempotent unless its route validates and persists it.
 *
 * UUIDv7 is used for both: its leading 48 bits are a Unix millisecond
 * timestamp, so IDs sort chronologically as plain strings — which keeps
 * B-tree inserts local and lets "newest first" be an ORDER BY id.
 */
import { uuidv7 } from "uuidv7";

/** A new UUIDv7, suitable as a primary key. Time-ordered and unique. */
export function newId(): string {
  return uuidv7();
}

/**
 * A key identifying one logical mutation attempt.
 *
 * Generated once when the user performs the action and reused for every retry
 * of that same action, including replays from the offline outbox.
 */
export function newIdempotencyKey(): string {
  return uuidv7();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shape check plus version/variant nibbles. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isUuidV7(value: unknown): value is string {
  if (!isUuid(value)) return false;
  const v = value as string;
  return v[14] === "7" && "89abAB".includes(v[19]);
}

/**
 * The embedded Unix-millisecond timestamp of a UUIDv7.
 * Useful for "created at" without a round trip, and for tests.
 */
export function timestampFromId(id: string): number {
  if (!isUuidV7(id)) throw new TypeError(`Not a UUIDv7: ${JSON.stringify(id)}`);
  return parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
}

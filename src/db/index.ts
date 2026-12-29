/**
 * Postgres.js client + Drizzle instance.
 *
 * Module-level singleton stashed on `globalThis` in development: Next.js dev
 * hot-reload re-evaluates modules on every edit, and without this guard each
 * reload opens a fresh connection pool until Postgres refuses new clients.
 *
 * `casing: "snake_case"` must match drizzle.config.ts — it is what lets the
 * schema files use camelCase properties without naming every column twice.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env and start Postgres with `npm run db:up`.",
  );
}

const isProduction = process.env.NODE_ENV === "production";

const globalForDb = globalThis as unknown as {
  __lifetrackerSql?: postgres.Sql;
};

const client =
  globalForDb.__lifetrackerSql ??
  postgres(connectionString, {
    // PGlite MUST run with DATABASE_POOL_MAX=1: its socket server hands concurrent
    // connections each other's results without raising an error.
    max: Number(process.env.DATABASE_POOL_MAX) || (isProduction ? 10 : 5),
    // On a phone the database is a private socket file, never a port other apps could reach.
    ...(process.env.DATABASE_SOCKET ? { path: process.env.DATABASE_SOCKET } : {}),
    // The phone's one connection stays open. When it closes, PGlite's socket server rolls back whatever is running,
    // and a backup shares that session: an idle timeout in the middle of one would spoil it. Opening it again costs time too.
    idle_timeout: process.env.DATABASE_SOCKET ? 0 : 20,
    max_lifetime: process.env.DATABASE_SOCKET ? 0 : 60 * 30,
    // Day-granular `date` columns come back as plain "YYYY-MM-DD" strings.
    // Never let the driver reinterpret them in the process timezone.
    types: {
      date: {
        to: 1082,
        from: [1082],
        serialize: (v: string) => v,
        parse: (v: string) => v,
      },
    },
  });

if (!isProduction) {
  globalForDb.__lifetrackerSql = client;
}

export const db = drizzle(client, { schema, casing: "snake_case" });

export { client as sql, schema };
export type Db = typeof db;

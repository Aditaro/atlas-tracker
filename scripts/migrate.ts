/**
 * Applies every migration in ./drizzle, then exits.
 *
 * Uses its own connection with `max: 1` rather than importing src/db — the
 * migrator runs DDL inside a transaction and must not be multiplexed across a
 * pool, and this script is short-lived so a pool would only delay exit.
 */
import "dotenv/config";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env and start Postgres with `npm run db:up`.",
  );
  process.exit(1);
}

async function main(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });

  try {
    console.log("Running migrations from ./drizzle …");
    await migrate(drizzle(client), { migrationsFolder: "./src/db/migrations" });
    console.log("Migrations applied.");
  } finally {
    await client.end();
  }
}

main(connectionString).catch((error) => {
  console.error("Migration failed:");
  console.error(error);
  process.exit(1);
});

/**
 * Production-safe migration entry point.
 *
 * The Docker runtime deliberately does not ship tsx or dotenv. Compose passes
 * DATABASE_URL directly, so this plain Node module can run before the server
 * starts without bringing development tooling into the image.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required to migrate Atlas.");
  process.exit(1);
}

const client = postgres(connectionString, { max: 1, onnotice: () => {} });

try {
  console.log("Applying database migrations …");
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("Migrations applied.");
} finally {
  await client.end();
}

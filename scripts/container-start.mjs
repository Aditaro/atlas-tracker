/**
 * The host reaches Compose Postgres at localhost:${POSTGRES_PORT}; a container
 * reaches the same database at db:5432. Build the latter here from the raw
 * Compose credentials so passwords with @, :, or / are encoded correctly and
 * the app never accidentally tries to connect back to its own localhost.
 */
import { spawn } from "node:child_process";

import { containerDatabaseUrl } from "./container-db-url.mjs";

const env = { ...process.env, DATABASE_URL: containerDatabaseUrl(process.env) };

function run(command, args, { forwardSignals = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: "inherit" });
    const forwardTerm = () => child.kill("SIGTERM");
    const forwardInt = () => child.kill("SIGINT");
    if (forwardSignals) {
      process.once("SIGTERM", forwardTerm);
      process.once("SIGINT", forwardInt);
    }
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (forwardSignals) {
        process.removeListener("SIGTERM", forwardTerm);
        process.removeListener("SIGINT", forwardInt);
      }
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited ${signal ?? code}`));
    });
  });
}

try {
  await run("node", ["scripts/migrate.mjs"]);
  await run("node", ["server.js"], { forwardSignals: true });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

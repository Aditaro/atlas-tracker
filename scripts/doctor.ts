/**
 * Fast, non-destructive setup validation for a fresh clone.
 *
 * It deliberately does not start Docker, contact the database, or print any
 * secret. Those are separate operational actions; this only catches the
 * configuration mistakes that otherwise surface later as a failed login or
 * opaque connection error.
 */
import "dotenv/config";

import { existsSync } from "node:fs";

const problems: string[] = [];
const warnings: string[] = [];
const production = process.argv.includes("--production");

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 20) {
  problems.push(`Node 20+ is required; found ${process.version}.`);
}

if (!existsSync(".env")) {
  problems.push("Missing .env. Copy .env.example to .env, then set SESSION_SECRET.");
}

if (!process.env.DATABASE_URL) {
  problems.push("DATABASE_URL is not set in .env.");
}

if (production) {
  const containerUrl = process.env.DATABASE_URL_DOCKER;
  if (containerUrl) {
    try {
      const parsed = new URL(containerUrl);
      if (parsed.hostname !== "db" || parsed.port !== "5432") {
        problems.push("DATABASE_URL_DOCKER must use host db and port 5432; the container cannot reach localhost.");
      }
    } catch {
      problems.push("DATABASE_URL_DOCKER is not a valid URL.");
    }
  } else if (!process.env.POSTGRES_USER || !process.env.POSTGRES_PASSWORD || !process.env.POSTGRES_DB) {
    problems.push("Set POSTGRES_USER, POSTGRES_PASSWORD, and POSTGRES_DB so the app container can derive its database URL.");
  }
}

const secret = process.env.SESSION_SECRET?.trim();
if (!secret) {
  problems.push("SESSION_SECRET is blank. Generate one with: openssl rand -base64 32");
} else if (secret.length < 32) {
  warnings.push("SESSION_SECRET is shorter than 32 characters; use a generated secret for deployments.");
}

if (process.env.POSTGRES_PASSWORD === "change-me") {
  warnings.push("POSTGRES_PASSWORD still uses the example value. Change it before exposing a deployment.");
}

for (const warning of warnings) console.warn(`Warning: ${warning}`);
for (const problem of problems) console.error(`Setup problem: ${problem}`);

if (problems.length > 0) process.exit(1);
console.log(production
  ? "Atlas production configuration looks ready. Next: docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build"
  : "Atlas setup looks ready. Next: npm run db:up && npm run db:migrate && npm run user:create");

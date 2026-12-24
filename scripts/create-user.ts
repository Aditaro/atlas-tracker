/**
 * Creates (or updates the password of) the account you sign in with.
 *
 *   npm run user:create
 *
 * Prompts by default so the password never lands in shell history. For an
 * unattended run on a server, set LT_EMAIL and LT_PASSWORD instead.
 */
import "dotenv/config";

import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { users } from "../src/db/schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.");
  process.exit(1);
}

/** Reads a line without echoing it back to the terminal. */
async function askHidden(question: string): Promise<string> {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const promise = rl.question(question);
  // `_writeToOutput` is the documented hook for suppressing echo.
  const anyRl = rl as unknown as { _writeToOutput: (s: string) => void };
  anyRl._writeToOutput = () => {};
  const answer = await promise;
  rl.close();
  stdout.write("\n");
  return answer;
}

async function main(url: string) {
  let email = process.env.LT_EMAIL;
  let password = process.env.LT_PASSWORD;

  if (!email || !password) {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    email = email || (await rl.question("Email: "));
    rl.close();
    password = password || (await askHidden("Password: "));
  }

  email = email.trim().toLowerCase();

  if (!email.includes("@")) {
    console.error("That doesn't look like an email address.");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Use a password of at least 8 characters.");
    process.exit(1);
  }

  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { casing: "snake_case" });

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      await db
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, existing.id));
      console.log(`Password updated for ${email}.`);
    } else {
      await db.insert(users).values({ email, passwordHash });
      console.log(`Created ${email}. You can sign in now.`);
    }
  } finally {
    await client.end();
  }
}

main(connectionString).catch((error) => {
  console.error("Could not create the user:");
  console.error(error);
  process.exit(1);
});

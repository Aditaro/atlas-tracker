/**
 * Production-container account bootstrap/reset.
 *
 * Run with `npm run user:create:container` after the Compose app is healthy.
 * Compose passes the database's parts rather than a URL, so it is put together
 * here the same way container-start.mjs does it for the app.
 */
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

import bcrypt from "bcryptjs";
import postgres from "postgres";

import { containerDatabaseUrl } from "./container-db-url.mjs";

const connectionString = process.env.DATABASE_URL || containerDatabaseUrl(process.env);

async function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  if (hidden) {
    // Node's readline writes the entered password through this hook. Suppress
    // it so operator input does not remain visible in the terminal scrollback.
    rl._writeToOutput = () => {};
  }
  const answer = await rl.question(question);
  rl.close();
  if (hidden) stdout.write("\n");
  return answer;
}

async function main() {
  if ((!process.env.LT_EMAIL || !process.env.LT_PASSWORD) && !stdin.isTTY) {
    throw new Error("Run this command in an interactive terminal, or set both LT_EMAIL and LT_PASSWORD.");
  }
  let email = process.env.LT_EMAIL || await ask("Email: ");
  const password = process.env.LT_PASSWORD || await ask("Password: ", true);
  email = email.trim().toLowerCase();

  if (!email.includes("@")) throw new Error("That doesn't look like an email address.");
  if (password.length < 8) throw new Error("Use a password of at least 8 characters.");

  const sql = postgres(connectionString, { max: 1, onnotice: () => {} });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const existing = await sql`select id from users where email = ${email} limit 1`;
    if (existing.length > 0) {
      await sql`update users set password_hash = ${passwordHash}, updated_at = now() where id = ${existing[0].id}`;
      console.log(`Password updated for ${email}.`);
    } else {
      await sql`insert into users (email, password_hash) values (${email}, ${passwordHash})`;
      console.log(`Created ${email}. You can sign in now.`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(`Could not create the user: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

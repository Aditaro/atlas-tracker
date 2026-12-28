/**
 * Atlas's own backup format, for moving between databases that can't read each other's dumps
 * (the laptop runs Postgres 17, the phone's PGlite is Postgres 19).
 *
 * A gzip file of JSON lines: a header, then each table's columns and rows (every value as
 * Postgres text), then a footer with a row count and content digest per table. Restoring
 * recomputes the digests from the database itself, so "verified" means identical contents.
 *
 * `query(text, params?)` must run on ONE connection and return an array of row objects.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, openSync, closeSync, fsyncSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { finished } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

const FORMAT = "atlas-backup";
const q = (name) => `"${name.replaceAll('"', '""')}"`;

const journal = (dir) => JSON.parse(readFileSync(join(dir, "meta/_journal.json"), "utf8")).entries;

/** Apply migrations up to `count` (default: all), recorded exactly as Drizzle records them. */
export async function migrateTo(query, dir, count = Infinity) {
  await query("create schema if not exists drizzle");
  await query("create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)");
  const done = await migrationCount(query);
  for (const entry of journal(dir).slice(done, count)) {
    const sql = readFileSync(join(dir, `${entry.tag}.sql`), "utf8");
    await query("begin");
    try {
      for (const statement of sql.split("--> statement-breakpoint")) if (statement.trim()) await query(statement);
      await query("insert into drizzle.__drizzle_migrations (hash, created_at) values ($1::text, $2::text::bigint)", [createHash("sha256").update(sql).digest("hex"), String(entry.when)]);
      await query("commit");
    } catch (error) {
      await query("rollback");
      throw new Error(`Migration ${entry.tag} failed: ${error.message}`, { cause: error });
    }
  }
}

async function migrationCount(query) {
  const [{ n }] = await query("select count(*)::int as n from drizzle.__drizzle_migrations");
  return n;
}

/** Tables and their writable columns; generated columns rebuild themselves. */
async function tables(query) {
  const rows = await query(`
    select c.relname as t, a.attname as c, format_type(a.atttypid, a.atttypmod) as type
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    order by c.relname, a.attname`);
  const map = new Map();
  for (const r of rows) map.set(r.t, [...(map.get(r.t) ?? []), { name: r.c, type: r.type }]);
  return map;
}

/** Text output must not depend on either machine's settings. */
const settings = ["set time zone 'UTC'", "set datestyle to 'ISO, YMD'", "set intervalstyle to 'postgres'", "set extra_float_digits to 3", "set bytea_output to 'hex'"];

async function* readRows(query, table, columns) {
  // Photos and recordings come one at a time so a large library never has to fit in memory.
  const size = columns.some((c) => c.type === "bytea") ? 1 : 500;
  await query(`declare atlas_c no scroll cursor for select ${columns.map((c, i) => `${q(c.name)}::text as c${i}`).join(", ")} from ${q(table)}`);
  for (;;) {
    const rows = await query(`fetch ${size} from atlas_c`);
    for (const row of rows) yield columns.map((_, i) => row[`c${i}`]);
    if (rows.length < size) break;
  }
  await query("close atlas_c");
}

/** Row order differs between databases, so digest the sorted row hashes. */
function digester() {
  const hashes = [];
  return {
    add: (line) => hashes.push(createHash("sha256").update(line).digest("base64")),
    result: () => ({ rows: hashes.length, digest: createHash("sha256").update(hashes.sort().join("\n")).digest("hex") }),
  };
}

/** One consistent snapshot, even while the app keeps writing. */
async function snapshot(query, fn) {
  for (const s of settings) await query(s);
  await query("begin isolation level repeatable read read only");
  try { return await fn(); } finally { await query("rollback"); }
}

export async function digests(query) {
  return snapshot(query, async () => {
    const out = {};
    for (const [table, columns] of await tables(query)) {
      const d = digester();
      for await (const row of readRows(query, table, columns)) d.add(JSON.stringify(row));
      out[table] = d.result();
    }
    return out;
  });
}

/** Write a backup. It appears under its final name only once complete and flushed to storage. */
export async function writeBackup(query, file, info = {}) {
  const temp = `${file}.partial`;
  const gzip = createGzip();
  const sink = createWriteStream(temp, { mode: 0o600 });
  gzip.pipe(sink);
  const done = Promise.all([finished(gzip), finished(sink)]);
  done.catch(() => {}); // surfaced by the await below
  const line = async (value) => {
    if (!gzip.write(`${JSON.stringify(value)}\n`)) await Promise.race([new Promise((r) => gzip.once("drain", r)), done]);
  };
  try {
    const footer = await snapshot(query, async () => {
      const header = { format: FORMAT, version: 1, createdAt: new Date().toISOString(), migrations: await migrationCount(query), ...info };
      await line(header);
      const counts = {};
      for (const [table, columns] of await tables(query)) {
        await line({ table, columns: columns.map((c) => c.name) });
        const d = digester();
        for await (const row of readRows(query, table, columns)) { d.add(JSON.stringify(row)); await line(row); }
        counts[table] = d.result();
      }
      await line({ end: true, tables: counts });
      return { ...header, tables: counts };
    });
    gzip.end();
    await done;
    for (const path of [temp]) { const fd = openSync(path, "r+"); fsyncSync(fd); closeSync(fd); }
    renameSync(temp, file);
    const dir = openSync(dirname(file), "r"); fsyncSync(dir); closeSync(dir);
    return footer;
  } catch (error) {
    gzip.destroy(); sink.destroy();
    rmSync(temp, { force: true });
    throw error;
  }
}

async function* lines(file) {
  const source = createReadStream(file);
  const gunzip = source.on("error", (e) => gunzip.destroy(e)).pipe(createGunzip());
  try {
    for await (const text of createInterface({ input: gunzip, crlfDelay: Infinity })) yield JSON.parse(text);
  } catch (error) {
    throw new Error(`This backup is damaged or incomplete (${error.message})`, { cause: error });
  } finally { source.destroy(); }
}

/**
 * Load a backup into an EMPTY database (blank, or migrated with no one in it) and prove the result is
 * identical. Never call it on a database that holds data: restore beside the live one, then swap.
 */
export async function restoreBackup(query, file, dir) {
  const input = lines(file);
  const { value: header } = await input.next();
  if (header?.format !== FORMAT || header.version !== 1) throw new Error("This isn't an Atlas backup");
  const known = journal(dir).length;
  if (header.migrations > known) throw new Error("This backup comes from a newer Atlas. Update this device first");
  const [{ n: existing }] = await query("select count(*)::int as n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r'");
  if (existing > 0) {
    const [{ n: people }] = await query("select count(*)::int as n from users");
    if (people > 0) throw new Error("The target database is not empty");
    // Already in a newer shape than this backup: back to blank first.
    if (await migrationCount(query) > header.migrations) for (const s of ["drop schema drizzle cascade", "drop schema public cascade", "create schema public"]) await query(s);
  }

  // Rebuild the shape the backup was made in, load it, then upgrade.
  await migrateTo(query, dir, header.migrations);
  const shape = await tables(query);
  for (const s of settings) await query(s);
  await query("begin");
  let footer;
  try {
    await query("set local session_replication_role = replica"); // rows arrive table by table, before what they point to
    // A migration may have put rows in a fresh database; the backup is the whole truth.
    await query(`truncate ${[...shape.keys()].map(q).join(", ")}`);
    let table, columns, batch = [];
    const flush = async () => {
      if (!batch.length) return;
      const values = batch.map((_, r) => `(${columns.map((c, i) => `$${r * columns.length + i + 1}::text::${c.type}`).join(",")})`).join(",");
      await query(`insert into ${q(table)} (${columns.map((c) => q(c.name)).join(",")}) values ${values}`, batch.flat());
      batch = [];
    };
    for await (const item of input) {
      if (footer) throw new Error("This backup is damaged: data after the end");
      if (Array.isArray(item)) {
        if (item.length !== columns?.length) throw new Error("This backup is damaged: row does not fit its table");
        batch.push(item);
        if (batch.length >= (columns.some((c) => c.type === "bytea") ? 1 : 200)) await flush();
      } else {
        await flush();
        if (item.end) { footer = item; continue; }
        const expected = shape.get(item.table);
        if (!expected || expected.map((c) => c.name).join() !== item.columns.join()) throw new Error(`This backup's ${item.table} table does not match its version`);
        table = item.table; columns = expected;
      }
    }
    if (!footer) throw new Error("This backup is incomplete: the end is missing");
    await query("commit");
  } catch (error) {
    await query("rollback");
    throw error;
  }

  const actual = await digests(query);
  for (const name of new Set([...Object.keys(actual), ...Object.keys(footer.tables)])) {
    if (actual[name]?.digest !== footer.tables[name]?.digest || actual[name]?.rows !== footer.tables[name]?.rows) {
      throw new Error(`Restore check failed: ${name} does not match the backup`);
    }
  }
  await migrateTo(query, dir);
  return { ...header, tables: footer.tables };
}

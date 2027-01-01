/**
 * Atlas on a phone: database, guard and Next server in one process. See docs/android-design.md.
 * Args: <private data dir>. Env: ATLAS_KEY (random per launch), ATLAS_PORT, TZ.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, closeSync, createReadStream, createWriteStream, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import module, { createRequire, syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { unpack } from "./empty.mjs";
import { migrateTo, restoreBackup, writeBackup } from "./portable.mjs";

const data = process.argv[2];
const key = Buffer.from(process.env.ATLAS_KEY ?? "");
if (!data || key.length < 32) throw new Error("ATLAS_KEY and a data directory are required");
delete process.env.ATLAS_KEY;
const here = import.meta.dirname;
const port = Number(process.env.ATLAS_PORT);
mkdirSync(data, { recursive: true, mode: 0o700 });
rmSync(join(data, "ready"), { force: true }); // left over from the last launch

/** Made on this device at first launch; never shipped in the app. */
function secrets() {
  const file = join(data, "secrets.json");
  if (!existsSync(file)) {
    const made = { session: randomBytes(48).toString("base64url"), totp: randomBytes(32).toString("base64") };
    writeFileSync(`${file}.partial`, JSON.stringify(made), { mode: 0o600, flush: true });
    renameSync(`${file}.partial`, file);
  }
  return JSON.parse(readFileSync(file, "utf8"));
}
const { session, totp } = secrets();

// The phone keeps its own log of what a program prints. Errors go there without the values someone typed.
const print = console.error;
const plain = (x) => (x instanceof Error ? [`${x.name}: ${x.message}`.replace(/\s*params:[^]*$/, ""), ...(x.stack ?? "").split("\n").filter((l) => /^\s+at /.test(l))].join("\n") : x);
// The last of it is kept in a file too, so Settings, About can show why a start or a nightly backup went wrong.
const logFile = join(data, "atlas.log");
try { writeFileSync(logFile, readFileSync(logFile, "utf8").split("\n").slice(-200).join("\n")); } catch { /* the first start */ }
const keep = (...args) => { try { appendFileSync(logFile, `${new Date().toISOString()} ${args.map(String).join(" ").split("\n").slice(0, 4).join(" ").slice(0, 600)}\n`, { mode: 0o600 }); } catch { /* a full phone must not stop Atlas */ } };
console.error = (...args) => { const safe = args.map(plain); print(...safe); keep("error", ...safe); };
process.on("uncaughtExceptionMonitor", (e) => keep("stopped", plain(e)));

const live = join(data, "db"), restored = join(data, "db-restored"), backups = join(data, "backups"), migrations = join(here, "drizzle");
const sync = (path) => { const fd = openSync(path, "r"); try { fsyncSync(fd); } finally { closeSync(fd); } };
const runner = (pg) => async (text, params) => (params ? (await pg.query(text, params)).rows : ((await pg.exec(text)).at(-1)?.rows ?? []));

// A verified restore is waiting: swap it in. The old database is set aside for a week; a reset has just made a backup instead.
// The marker says which: empty is a restore, "reset" starts afresh, "wipe" starts afresh and keeps no copy.
const aside = join(data, "db-before-restore"), marker = join(restored, "VERIFIED"), swap = existsSync(marker) ? readFileSync(marker, "utf8") : null;
if (swap === "reset" || swap === "wipe") for (const gone of [live, aside, logFile, ...(swap === "wipe" ? [backups] : [])]) rmSync(gone, { recursive: true, force: true });
if (swap !== null) {
  // Stopping at any point here is safe: the marker stays until the last step, so the next start carries on.
  if (existsSync(live)) {
    rmSync(aside, { recursive: true, force: true });
    renameSync(live, aside);
  }
  if (swap === "") renameSync(restored, live);
}
if (existsSync(aside) && Date.now() - statSync(aside).ctimeMs > 7 * 86_400_000) rmSync(aside, { recursive: true, force: true });
rmSync(join(data, "export.atlas"), { force: true }); // already saved where you chose
rmSync(join(live, "VERIFIED"), { force: true });
for (const gone of [restored, `${restored}-partial`, `${live}-partial`]) rmSync(gone, { recursive: true, force: true }); // attempts that never finished

/**
 * Postgres is set up for a server. One person needs far less: a 16 MB cache instead of 128 (about 130 MB less memory, no slower),
 * and a journal that shrinks back after a busy day instead of keeping up to 97 MB of storage.
 */
const small = { startParams: [...PGlite.defaultStartParams, ...["shared_buffers=16MB", "min_wal_size=32MB", "max_wal_size=48MB"].flatMap((s) => ["-c", s])] };

/** Open the database in `dir`. With none there yet, unpack the empty one Atlas carries, or else make one, which takes seconds. */
async function openDb(dir) {
  if (!existsSync(dir)) {
    const partial = `${dir}-partial`;
    let placed = false;
    try {
      await unpack(join(here, "empty.db"), partial);
      renameSync(partial, dir); // only once whole: being cut off before this leaves no half database
      placed = true;
      sync(data);
      const pg = await PGlite.create(dir, small);
      await pg.query("select 1 from drizzle.__drizzle_migrations");
      return pg;
    } catch (error) {
      console.error("the ready-made database can't be used, making one", error);
      rmSync(placed ? dir : partial, { recursive: true, force: true }); // only ever what was unpacked a moment ago
    }
  }
  return PGlite.create(dir, small);
}

mkdirSync(backups, { recursive: true, mode: 0o700 });
const existed = existsSync(live);
const db = await openDb(live);
const query = runner(db);

const KEEP = 7;
const saved = () => readdirSync(backups).filter((f) => f.endsWith(".atlas")).sort();
/** Written beside the older ones and only counted once complete, so a failure can't cost you a good backup. */
async function backup() {
  const file = join(backups, `atlas-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.atlas`);
  await writeBackup(query, file, { device: "phone" });
  // Seven different days, up to three from each: a busy afternoon must never push out last week.
  const days = [...new Set(saved().map((f) => f.slice(0, 16)))].sort().slice(-KEEP);
  for (const old of saved()) {
    const sameDay = saved().filter((f) => f.slice(0, 16) === old.slice(0, 16));
    if (!days.includes(old.slice(0, 16)) || sameDay.indexOf(old) < sameDay.length - 3) rmSync(join(backups, old));
  }
  return file;
}
if (existed) {
  // An update is about to change the database's shape: keep a copy of how it was.
  const [{ n }] = await query("select count(*)::int as n from drizzle.__drizzle_migrations").catch(() => [{ n: 0 }]);
  const known = JSON.parse(readFileSync(join(migrations, "meta/_journal.json"), "utf8")).entries.length;
  if (n > 0 && n < known) await backup();
}
await migrateTo(query, migrations);
let [user] = await query("select id from users order by created_at limit 1");
// One person, one phone: the app signs itself in, so this password is never typed or used.
if (!user) [user] = await query("insert into users (email, password_hash, timezone) values ('me@atlas.local', '!', $1) returning id", [process.env.TZ || "UTC"]);

const socket = join(data, "db.sock");
rmSync(socket, { force: true });
// Exactly one connection: with more, PGlite's server mixes up their results.
await new PGLiteSocketServer({ db, path: socket, maxConnections: 1 }).start();

/**
 * PGlite never asks the phone to put its files on storage, so do it here. This runs without
 * yielding, so no write can land halfway: what reaches storage is one consistent moment.
 */
let flushed = 0;
/** Put every changed file and folder under `root` onto storage. */
function syncTree(root, since = 0) {
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (statSync(path).mtimeMs >= since) sync(path);
    }
    if (statSync(dir).mtimeMs >= since) sync(dir);
  };
  walk(root);
}
function flush() {
  const now = Date.now();
  syncTree(live, flushed);
  flushed = now - 2_000; // file times are coarse; overlap rather than miss one
}
const tryFlush = () => { try { flush(); } catch (error) { console.error("flush failed", error); } };
setInterval(tryFlush, 15_000).unref();

/** The same signed session src/lib/session.ts checks: a JWT, HS256, good for 30 days. */
const token = () => {
  const now = Math.floor(Date.now() / 1000), part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "HS256" })}.${part({ userId: user.id, iat: now, exp: now + 30 * 86_400 })}`;
  return `${body}.${createHmac("sha256", session).update(body).digest("base64url")}`;
};
const allowed = (req) => {
  const given = Buffer.from(/(?:^|;\s*)atlas_key=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "");
  return given.length === key.length && timingSafeEqual(given, key);
};

/** Run something with the database to itself: new requests wait, running ones finish first. */
let busy = 0, gate = null, idle = null;
async function alone(work) {
  while (gate) await gate;
  let open;
  gate = new Promise((r) => (open = r));
  try {
    if (busy) await new Promise((r) => (idle = r));
    return await work();
  } finally { gate = null; idle = null; open(); }
}
const dailyBackup = () => {
  const last = saved().at(-1);
  if (last && Date.now() - statSync(join(backups, last)).mtimeMs < 20 * 3_600_000) return null;
  return alone(async () => {
    await backup();
    // Nothing else tidies PGlite: without this, space left by changes is never used again and queries are planned blind.
    await db.exec("vacuum analyze");
  });
};
const reply = (res, status, body) => { res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body)); };

let restoreReady = false;
/** What only the phone can do: its own files. Everything else is ordinary Atlas. */
async function device(req, res) {
  if (req.url === "/__device/backups" && req.method === "GET") {
    return reply(res, 200, { backups: saved().reverse().map((name) => ({ name, bytes: statSync(join(backups, name)).size })) });
  }
  if (req.url === "/__device/backup" && req.method === "GET") {
    // Android asks twice for one save (once to learn the name), so a copy made moments ago is reused.
    // It lives outside the daily backups and never counts against them.
    const file = join(data, "export.atlas");
    await alone(async () => {
      if (!existsSync(file) || Date.now() - statSync(file).mtimeMs > 120_000) await writeBackup(query, file, { device: "phone" });
    });
    setTimeout(() => { if (existsSync(file) && Date.now() - statSync(file).mtimeMs > 120_000) rmSync(file, { force: true }); }, 600_000).unref();
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": statSync(file).size, "content-disposition": `attachment; filename="atlas-${new Date().toISOString().slice(0, 10)}.atlas"` });
    return pipeline(createReadStream(file), res);
  }
  if (req.url === "/__device/restore" && req.method === "POST") {
    const incoming = join(data, "incoming.atlas");
    let next;
    try {
      await pipeline(req, createWriteStream(incoming, { mode: 0o600 }));
      restoreReady = false;
      rmSync(restored, { recursive: true, force: true });
      next = await openDb(restored);
      const done = await restoreBackup(runner(next), incoming, migrations);
      const [{ n }] = await runner(next)("select count(*)::int as n from users");
      if (!n) throw new Error("This backup has no one in it");
      await next.close();
      syncTree(restored); // on storage before anything can point to it
      await alone(backup); // the way back, if you change your mind
      restoreReady = true;
      return reply(res, 200, { createdAt: done.createdAt, rows: Object.values(done.tables).reduce((a, t) => a + t.rows, 0) });
    } catch (error) {
      await next?.close().catch(() => {});
      rmSync(restored, { recursive: true, force: true });
      return reply(res, 400, { error: `${error.message}. Nothing was changed.` });
    } finally { rmSync(incoming, { force: true }); }
  }
  // Only now does it take effect. If the page vanished during the check, nothing changes behind your back.
  if (req.url === "/__device/restore/confirm" && req.method === "POST") {
    if (!restoreReady) return reply(res, 409, { error: "Choose the backup again. Nothing was changed." });
    writeFileSync(join(restored, "VERIFIED"), "", { flush: true });
    syncTree(restored, Date.now() - 5_000);
    return reply(res, 200, { ok: true });
  }
  // Start afresh. Like a restore, it happens at the next start, so stopping halfway leaves everything as it was.
  if ((req.url === "/__device/reset" || req.url === "/__device/reset/wipe") && req.method === "POST") {
    const wipe = req.url.endsWith("/wipe");
    restoreReady = false;
    rmSync(restored, { recursive: true, force: true });
    if (!wipe) await alone(backup);
    mkdirSync(restored, { mode: 0o700 });
    // Named only once its contents are safely written: a half-written marker must never be read as something else.
    writeFileSync(join(restored, "marker"), wipe ? "wipe" : "reset", { flush: true });
    renameSync(join(restored, "marker"), marker);
    syncTree(restored);
    return reply(res, 200, { ok: true });
  }
  return reply(res, 404, { error: "Not found" });
}

/** Other apps can reach this port, so nothing gets past here without this launch's key. */
const guard = (next) => async (req, res) => {
  if (!allowed(req) || req.headers.host !== `127.0.0.1:${port}`) { res.writeHead(403).end(); return; }
  if (req.url === "/__start") {
    res.writeHead(303, { location: "/", "set-cookie": `lt_session=${token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` }).end();
    return;
  }
  if (req.url === "/__flush" && req.method === "POST") {
    try { await dailyBackup(); } catch (error) { console.error("backup failed", error); }
    flush();
    res.writeHead(204).end();
    return;
  }
  if (req.url.startsWith("/__device/")) {
    // A page on another site could make the browser send our cookie; it can't fake this.
    if (req.method !== "GET" && req.headers.origin !== `http://127.0.0.1:${port}`) { res.writeHead(403).end(); return; }
    return device(req, res).catch((error) => { console.error("device request failed", error); if (!res.headersSent) reply(res, 500, { error: "That didn't work. Try again." }); else res.destroy(); });
  }
  // The server is always on this device; a page cache could only show stale screens after an update.
  // So the page gets a worker that does nothing, not a missing file to complain about on every screen.
  if (req.url === "/sw.js") { res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" }).end('self.addEventListener("install", () => self.skipWaiting());'); return; }
  while (gate) await gate;
  // Gave up while waiting: its close event is already gone, and counting it would jam every later backup.
  if (res.destroyed || req.destroyed) return;
  busy++;
  res.once("close", () => { if (--busy === 0) idle?.(); });
  return next(req, res);
};
const create = http.createServer;
http.createServer = (...args) => {
  const i = args.findIndex((a) => typeof a === "function");
  if (i < 0) throw new Error("Refusing to start a server without the guard");
  args[i] = guard(args[i]);
  return create(...args);
};
syncBuiltinESMExports();

Object.assign(process.env, {
  NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", PORT: String(port), HOSTNAME: "127.0.0.1",
  DATABASE_URL: "postgres://postgres:postgres@localhost/postgres", DATABASE_SOCKET: socket, DATABASE_POOL_MAX: "1",
  ATLAS_DEVICE: "phone", ATLAS_LOG: logFile, SESSION_SECRET: session, TOTP_ENCRYPTION_KEY: totp,
});
// Your own copy, or the shared one it updated itself to: Updates.kt keeps its opening pictures beside the data.
if (existsSync(join(here, "personal")) || existsSync(join(data, "../opening"))) process.env.ANILIST_URL ??= "https://graphql.anilist.co";
process.chdir(join(here, "bundle"));
createRequire(import.meta.url)(join(here, "bundle/server.js"));

// Tell the app only once WE hold the port, so the window can never talk to an impostor.
for (let i = 0; ; i++) {
  const ok = await new Promise((done) => {
    http.get({ host: "127.0.0.1", port, path: "/api/health", headers: { cookie: `atlas_key=${key}` } }, (r) => { r.resume(); done(r.statusCode === 200); }).on("error", () => done(false));
  });
  if (ok) break;
  if (i > 400) throw new Error("The server did not start");
  await new Promise((r) => setTimeout(r, 25));
}
writeFileSync(join(data, "ready"), String(process.pid));
const keepCompiled = () => module.flushCompileCache?.(); // Node 22+; Android never lets the process exit cleanly
keepCompiled();
const ready = `Atlas is ready in ${Math.round(performance.now())} ms`;
console.log(ready); keep(ready);
setTimeout(tryFlush, 3_000).unref(); // the first one goes through every file, so let the first page go ahead of it
setTimeout(keepCompiled, 20_000).unref(); // include the pages opened first

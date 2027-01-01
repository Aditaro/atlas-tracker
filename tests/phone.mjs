/** The phone server end to end, on this computer: `npm run build && npm run test:phone`. Uses only temporary folders. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { pack, unpack } from "../android/server/empty.mjs";
import { migrateTo, writeBackup } from "../scripts/lib/portable.mjs";

const root = mkdtempSync(join(tmpdir(), "atlas-phone-")), app = join(root, "app");
const port = 42_000 + Math.floor(Math.random() * 900), origin = `http://127.0.0.1:${port}`;
let child;
async function start(data) {
  const key = randomBytes(32).toString("hex");
  rmSync(join(data, "ready"), { force: true }); // as the Android app does, so the last launch can't answer for this one
  child = spawn(process.execPath, [join(app, "main.mjs"), data], { env: { ...process.env, ATLAS_KEY: key, ATLAS_PORT: String(port), ATLAS_ANDROID: "17, Test phone", TZ: "Asia/Kolkata" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (log += d));
  for (let i = 0; !existsSync(join(data, "ready")); i++) { assert.ok(child.exitCode === null && i < 600, `did not start:\n${log}`); await new Promise((r) => setTimeout(r, 50)); }
  const call = (path, init = {}, cookie = `atlas_key=${key}`) => fetch(origin + path, { redirect: "manual", ...init, headers: { cookie, ...(init.method && init.method !== "GET" ? { origin } : {}), ...init.headers } });
  const session = (await call("/__start")).headers.get("set-cookie").split(";")[0];
  return { key, session, call, log: () => log, me: (path, body, method = "POST") => call(path, body ? { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}, `atlas_key=${key}; ${session}`) };
}
const kill = () => new Promise((r) => { child.once("exit", r); child.kill("SIGKILL"); });
const titles = async (a) => (await (await a.me("/notes")).text()).match(/Note (one|two|three)/g)?.filter((t, i, all) => all.indexOf(t) === i).sort() ?? [];
const note = async (a, title) => assert.equal((await a.me("/api/notes", { title, bodyMd: "x", kind: "note" })).status, 201);

try {
  execFileSync(process.execPath, ["android/server/build.mjs", app], { stdio: "ignore" });
  for (const f of readdirSync(app, { recursive: true, withFileTypes: true })) if (f.isFile()) {
    const data = readFileSync(join(f.parentPath, f.name));
    for (const mine of [process.cwd(), encodeURIComponent(process.cwd())]) assert.ok(!data.includes(mine), `${f.name} names the folder it was built in`);
    assert.ok(!f.name.startsWith(".env"), "this computer's secrets stay here");
  }
  assert.match(readFileSync(join(app, "quotes.txt"), "utf8"), /^([^\t\n]+\t[^\t\n]+\n){5,}$/, "quotes for the opening screen, each with its source");

  // The ready-made database: complete, and with nothing in it about anyone or where it was made.
  const empty = join(app, "empty.db"), whole = readFileSync(empty), look = join(root, "look");
  await unpack(empty, look);
  for (const f of readdirSync(look, { recursive: true, withFileTypes: true })) if (f.isFile()) for (const mine of [process.cwd(), homedir(), "atlas-empty-"]) assert.ok(!readFileSync(join(f.parentPath, f.name)).includes(mine), `${f.name} names a folder of this computer`);
  const runner = (pg) => async (text, params) => (params ? (await pg.query(text, params)).rows : ((await pg.exec(text)).at(-1)?.rows ?? []));
  const made = await PGlite.create(look), ask = runner(made);
  assert.deepEqual(await ask("select (select count(*)::int from users) as people, (select count(*)::int from drizzle.__drizzle_migrations) as migrations, current_setting('timezone') as zone"),
    [{ people: 0, migrations: JSON.parse(readFileSync("src/db/migrations/meta/_journal.json", "utf8")).entries.length, zone: "UTC" }]);
  await made.close();

  // A backup from an older Atlas, to restore further down.
  const oldFile = join(root, "old.atlas"), oldPg = await PGlite.create(), old = runner(oldPg);
  await migrateTo(old, "src/db/migrations", 26);
  await old("with u as (insert into users (email, password_hash) values ('me@atlas.local', '!') returning id) insert into notes (user_id, title, body_md) select id, 'Note two', 'x' from u");
  await writeBackup(old, oldFile);
  await oldPg.close();

  // A first start cut off while unpacking, then one with a damaged file, then a file that is whole but no database.
  const junk = join(root, "junk"); mkdirSync(junk); writeFileSync(join(junk, "PG_VERSION"), "19\n");
  for (const [why, spoil, fallsBack] of [
    ["cut off", (dir) => { mkdirSync(join(dir, "db-partial"), { recursive: true }); writeFileSync(join(dir, "db-partial/PG_VERSION"), "19\n"); }, false],
    ["damaged", () => { const bad = Buffer.from(whole); bad[bad.length >> 1] ^= 1; writeFileSync(empty, bad); }, true],
    ["no database", () => pack(junk, empty), true],
  ]) {
    const dir = join(root, why.replace(" ", "-"));
    spoil(dir);
    const s = await start(dir);
    writeFileSync(empty, whole);
    assert.equal(/ready-made database can't be used/.test(s.log()), fallsBack, `${why}: ${s.log()}`);
    assert.equal((await s.me("/")).headers.get("location"), "/welcome", `${why}: Atlas still starts`);
    await note(s, "Note one");
    await kill();
    const again = await start(dir);
    assert.deepEqual(await titles(again), ["Note one"], `${why}: and keeps what you save`);
    assert.ok(!existsSync(join(dir, "db-partial")), `${why}: nothing is left over`);
    await kill();
  }

  const data = join(root, "data");
  let a = await start(data);
  assert.doesNotMatch(a.log(), /ready-made database/, "a first start uses the ready-made database");

  // Nobody gets in without this launch's key.
  for (const cookie of ["", "atlas_key=x", `atlas_key=${randomBytes(32).toString("hex")}`, a.session]) for (const path of ["/", "/api/health", "/__start", "/__device/backup", "/icon-192.png"]) assert.equal((await a.call(path, {}, cookie)).status, 403, `${path} with "${cookie.slice(0, 12)}"`);
  assert.equal((await a.call("/__device/restore", { method: "POST", headers: { origin: "https://evil.test" }, body: "x" })).status, 403, "another site can't trigger a restore");
  for (const [path, words] of [["/privacy", "What leaves your device"], ["/terms", "It is not professional advice"]]) assert.match(await (await a.me(path)).text(), new RegExp(words), `${path} opens`);
  assert.match((await a.me("/api/media/anilist?user=x")).status + (await (await a.me("/api/media/anilist?user=x")).text()), /502.*switched off/, "AniList is off in the shared app");
  const first = await a.me("/");
  assert.deepEqual([first.status, first.headers.get("location")], [307, "/welcome"], "first launch says hello");
  assert.equal((await a.me("/welcome")).status, 200);
  assert.equal((await a.me("/api/settings", { name: "Tester", timezone: "Asia/Kolkata", currency: "INR", theme: "system", weekStartsOn: 1 }, "PATCH")).status, 200);
  assert.equal((await a.me("/")).status, 200);

  // A backup taken while the app is busy saving holds one consistent moment.
  await note(a, "Note one");
  const during = Promise.all(Array.from({ length: 12 }, (_, i) => a.me("/api/tasks", { title: `T${i}` })));
  const res = await a.me("/__device/backup");
  assert.equal(res.status, 200);
  const file = Buffer.from(await res.arrayBuffer());
  assert.ok((await during).every((r) => r.status === 201), "saves wait their turn, none fail");
  await note(a, "Note two");
  assert.equal((await a.call("/__flush", { method: "POST" })).status, 204);
  const kept = readdirSync(join(data, "backups"));
  assert.equal(kept.length, 1, "one a day, not one per close");

  // Bad files change nothing.
  for (const [why, bytes] of [["not a backup", Buffer.from("hello")], ["cut short", file.subarray(0, file.length - 500)], ["empty", Buffer.alloc(0)]]) {
    const r = await a.call("/__device/restore", { method: "POST", body: bytes }, `atlas_key=${a.key}`);
    assert.equal(r.status, 400, why);
    assert.match((await r.json()).error, /Nothing was changed/);
  }
  assert.deepEqual(await titles(a), ["Note one", "Note two"]);
  assert.equal((await a.me("/media/import")).status, 307, "no import in the shared app");
  mkdirSync(join(data, "../opening")); // what a personal copy leaves when it updates itself to the shared one
  await kill(); a = await start(data);
  assert.equal((await a.me("/media/import")).status, 200, "your own copy keeps the import");
  rmSync(join(data, "../opening"), { recursive: true });
  assert.deepEqual(await titles(a), ["Note one", "Note two"], "saved work survives being killed");

  // A good one takes over on the next start; the old database is still there.
  const ok = await a.call("/__device/restore", { method: "POST", body: file }, `atlas_key=${a.key}`);
  assert.equal(ok.status, 200, await ok.clone().text());
  assert.deepEqual(await titles(a), ["Note one", "Note two"], "nothing moves until the restart");
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), ["Note one", "Note two"], "checked but never confirmed: it must not take over later");
  assert.equal((await a.call("/__device/restore/confirm", { method: "POST" }, `atlas_key=${a.key}`)).status, 409, "nothing is waiting");
  assert.equal((await a.call("/__device/restore", { method: "POST", body: file }, `atlas_key=${a.key}`)).status, 200);
  assert.equal((await a.call("/__device/restore/confirm", { method: "POST" }, `atlas_key=${a.key}`)).status, 200);
  await kill();
  // The worst moment to die: old one set aside, new one not yet in place.
  renameSync(join(data, "db"), join(data, "db-before-restore"));
  a = await start(data);
  assert.deepEqual(await titles(a), ["Note one"], "restored to the moment of the backup");
  assert.ok(existsSync(join(data, "db-before-restore")), "what you had is kept");
  assert.ok(!existsSync(join(data, "db", "VERIFIED")));
  await note(a, "Note three");
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), ["Note one", "Note three"], "and it stays");

  // Reset: nothing until the restart, then a fresh Atlas with one last backup to go back to.
  assert.equal((await a.call("/__device/reset", { method: "POST", headers: { origin: "https://evil.test" } })).status, 403, "another site can't clear Atlas");
  const before = readdirSync(join(data, "backups")).length;
  assert.equal((await a.call("/__device/reset", { method: "POST" }, `atlas_key=${a.key}`)).status, 200);
  assert.deepEqual(await titles(a), ["Note one", "Note three"], "nothing goes until the restart");
  assert.ok(readdirSync(join(data, "backups")).length > before || before >= 3, "a last backup is kept");
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), [], "all clear");
  assert.ok(!existsSync(join(data, "db-before-restore")), "only the backup is kept, not the old database");
  assert.equal((await a.me("/")).headers.get("location"), "/welcome", "and it says hello again");
  await note(a, "Note two");
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), ["Note two"], "a reset happens once");
  const last = readdirSync(join(data, "backups")).sort().at(-1);
  assert.equal((await a.call("/__device/restore", { method: "POST", body: readFileSync(join(data, "backups", last)) }, `atlas_key=${a.key}`)).status, 200);
  assert.equal((await a.call("/__device/restore/confirm", { method: "POST" }, `atlas_key=${a.key}`)).status, 200);
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), ["Note one", "Note three"], "that backup brings everything back");
  // One from an older Atlas is loaded in its own shape and then brought up to date.
  const older = await a.call("/__device/restore", { method: "POST", body: readFileSync(oldFile) }, `atlas_key=${a.key}`);
  assert.equal(older.status, 200, await older.clone().text());
  assert.equal((await a.call("/__device/restore/confirm", { method: "POST" }, `atlas_key=${a.key}`)).status, 200);
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), ["Note two"], "an older backup still restores");
  // The other kind leaves no copy anywhere on the phone.
  assert.equal((await a.call("/__device/reset/wipe", { method: "POST" }, `atlas_key=${a.key}`)).status, 200);
  await kill(); a = await start(data);
  assert.deepEqual(await titles(a), []);
  assert.deepEqual([readdirSync(join(data, "backups")).length, existsSync(join(data, "db-before-restore")), existsSync(join(data, "export.atlas"))], [0, false, false], "no copy is left");

  // Only the newest seven are kept.
  const kept7 = () => readdirSync(join(data, "backups")).sort();
  for (const f of kept7()) rmSync(join(data, "backups", f));
  for (let i = 1; i < 10; i++) writeFileSync(join(data, "backups", `atlas-2020-01-0${i}T00-00-00.atlas`), "old");
  for (let i = 0; i < 6; i++) await (await a.me("/__device/backup")).arrayBuffer();
  assert.equal(kept7().length, 9, "saving a file by hand never touches the daily ones");
  for (const f of kept7()) utimesSync(join(data, "backups", f), 1, 1);
  assert.equal((await a.call("/__flush", { method: "POST" })).status, 204);
  assert.equal(kept7().length, 7, "seven days are kept"); assert.match(kept7()[0], /2020-01-04/);

  // Pages opened and abandoned during a backup must not jam the next one.
  for (let round = 0; round < 3; round++) {
    rmSync(join(data, "export.atlas"), { force: true });
    const saving = a.me("/__device/backup").then((r) => r.arrayBuffer());
    for (let i = 0; i < 8; i++) { const stop = new AbortController(); a.call("/notes", { signal: stop.signal }, `atlas_key=${a.key}; ${a.session}`).catch(() => {}); setTimeout(() => stop.abort(), 5 + i * 4); }
    assert.ok((await Promise.race([saving, new Promise((r) => setTimeout(r, 15_000, null))]))?.byteLength > 1000, "a backup finished");
  }
  assert.equal((await Promise.race([a.me("/notes"), new Promise((r) => setTimeout(r, 10_000, { status: "frozen" }))])).status, 200, "and Atlas still answers");
  const about = await (await a.me("/settings/about")).text();
  assert.match(about, /Android 17, Test phone/);
  assert.match(about, /Atlas is ready in \d+ ms/, "About shows how the last start went");
  assert.equal((await a.me("/api/diagnostics", {}, "DELETE")).status, 200);
  assert.equal(readFileSync(join(data, "atlas.log"), "utf8"), "", "clearing the log clears that too");
  // What goes wrong is answered too, by files a normal day never opens. The phone carries only part of Next, so a missing one shows up here.
  for (const [path, init, status] of [
    ["/nowhere", {}, 404], ["/nowhere", { method: "POST", body: "x" }, 404], ["/_next/static/chunks/gone.js", {}, 404], ["/_next/image?url=%2Ficon-192.png&w=64&q=75", {}, 404],
    ["/_next/data/x/notes.json", {}, 404], ["/%E0%A4%A", {}, 404], ["/notes/not-an-id", {}, 404], ["/api/nowhere", {}, 404], ["/api/notes", { method: "PUT" }, 405],
    ["/api/notes", { method: "POST", body: "{", headers: { "content-type": "application/json" } }, 400], ["/notes", { method: "POST", body: "[]", headers: { "next-action": "0".repeat(42), "content-type": "text/plain" } }, 409],
    ["/notes", { headers: { rsc: "1" } }, 307], ["/notes", { method: "HEAD" }, 200], ["/decisions/x", {}, 307], ["/notes/", {}, 308], ["/icon-192.png", { headers: { range: "bytes=0-9" } }, 206], ["/manifest.webmanifest", {}, 200],
  ]) {
    const r = await a.call(path, init, `atlas_key=${a.key}; ${a.session}`);
    await r.arrayBuffer();
    assert.equal(r.status, status, `${init.method ?? "GET"} ${path}`);
  }
  assert.equal((await a.call("/notes")).headers.get("location"), "/login?next=%2Fnotes", "signed out goes to the sign-in page");
  assert.doesNotMatch(a.log(), /Cannot find (module|package)|MODULE_NOT_FOUND|ENOENT/, "nothing the server asked for was left out");
  assert.ok(!readFileSync(join(app, "main.mjs"), "utf8").includes("SESSION_SECRET=") && !readdirSync(join(app, "bundle")).some((f) => f.startsWith(".env")));
  await kill();
  const after = await PGlite.create(join(data, "db"));
  assert.ok((await after.query("select reltuples from pg_class where relname = 'notes'")).rows[0].reltuples >= 0, "the daily backup also tidies the database");
  await after.close();
  console.log("Phone server test passed.");
} finally { child?.kill("SIGKILL"); rmSync(root, { recursive: true, force: true }); }

/**
 * Disposable authenticated runtime smoke test.
 *
 * It never touches the configured Atlas database: this script creates a
 * randomly named sibling database, migrates it, starts the production server,
 * exercises a few high-risk write paths, and drops that database in `finally`.
 * It is intentionally separate from `npm run check`: it needs a local
 * Postgres role with CREATEDB and permission to bind a local port.
 */
import "dotenv/config";

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { SignJWT } from "jose";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { totpCode } from "../src/lib/two-factor";
import { bundle as buildBundle } from "../scripts/bundle.mjs";
import { digests, migrateTo, restoreBackup, writeBackup } from "../scripts/lib/portable.mjs";

const configuredUrl = process.env.DATABASE_URL;
const sessionSecret = process.env.SESSION_SECRET;
if (!configuredUrl || !sessionSecret) {
  throw new Error("DATABASE_URL and SESSION_SECRET must be set in .env");
}

const databaseName = `atlas_audit_${randomUUID().replaceAll("-", "")}`;
const isolatedUrl = new URL(configuredUrl);
isolatedUrl.pathname = `/${databaseName}`;
isolatedUrl.search = "";
/**
 * ATLAS_INTEGRATION_DB=pglite runs the same suite on an in-memory PGlite served over the Postgres
 * protocol: the database a phone build would use. The configured database is never contacted.
 */
const usePglite = process.env.ATLAS_INTEGRATION_DB === "pglite";
let isolatedDatabaseUrl = isolatedUrl.toString();
/** The trimmed server as a device would get it, run from outside the project. */
let bundle: string | undefined;
let stopPglite: (() => Promise<void>) | undefined;
const port = 31_000 + Math.floor(Math.random() * 500);
const baseUrl = `http://127.0.0.1:${port}`;
const integrationTotpKey = randomBytes(32).toString("base64");
const nextCommand = process.env.ATLAS_INTEGRATION_MODE === "development" ? "dev" : "start";
const admin = postgres(configuredUrl, { max: 1, onnotice: () => {} });

let databaseCreated = false;
let server: ChildProcess | undefined;

function assertUuid(value: unknown): asserts value is string {
  assert.match(
    String(value),
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  );
}

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // The server has not accepted connections yet.
    }
    await delay(200);
  }
  throw new Error("Timed out waiting for the isolated Atlas server");
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill("SIGTERM");
  await Promise.race([once(server, "exit"), delay(5_000)]);
  if (server.exitCode === null) {
    server.kill("SIGKILL");
    await once(server, "exit");
  }
}

async function main() {
  try {
    // `databaseName` is generated from UUID hex only, so quoting it here is
    // sufficient and cannot interpolate caller-controlled SQL.
    if (usePglite) {
      const { PGlite } = await import("@electric-sql/pglite");
      const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
      const lite = await PGlite.create();
      const dbPort = port + 1_000;
      const socket = new PGLiteSocketServer({ db: lite, host: "127.0.0.1", port: dbPort, maxConnections: 20 });
      await socket.start();
      isolatedDatabaseUrl = `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`;
      stopPglite = async () => { await socket.stop(); await lite.close(); };
    } else {
      await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
      databaseCreated = true;
    }

    const migrationClient = postgres(isolatedDatabaseUrl, {
      max: 1,
      onnotice: () => {},
    });
    try {
      await migrate(drizzle(migrationClient), { migrationsFolder: "./src/db/migrations" });
    } finally {
      await migrationClient.end();
    }

    const sql = postgres(isolatedDatabaseUrl, { max: 1, onnotice: () => {} });
    const userId = randomUUID();
    try {
      const password = "isolated-integration-password";
      await sql`
        insert into users (id, email, password_hash)
        values (${userId}, 'audit@example.test', ${await bcrypt.hash(password, 12)})
      `;

      const cookie = `lt_session=${await new SignJWT({ userId })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(new TextEncoder().encode(sessionSecret))}`;
      const request = async (path: string, options: RequestInit = {}) => {
        const response = await fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            cookie,
            ...(options.body ? { "content-type": "application/json" } : {}),
            ...options.headers,
          },
        });
        return {
          response,
          body: await response.json().catch(() => null) as Record<string, unknown> | null,
        };
      };

      // A stand-in AniList: canned replies, and it records everything Atlas sends out.
      const outbound: string[] = [];
      const anilist = createServer((req, res) => {
        let raw = "";
        req.on("data", (c) => (raw += c)).on("end", () => {
          outbound.push(raw);
          const { variables: v } = JSON.parse(raw);
          const m = (id: number) => ({ id, type: "ANIME", format: "TV", title: { romaji: `Title ${id}`, english: null }, episodes: 12, chapters: null, countryOfOrigin: "JP" });
          const read = (id: number, format: string, countryOfOrigin: string) => entry(id, "PLANNING", { media: { ...m(id), type: "MANGA", format, episodes: null, chapters: 201, countryOfOrigin } });
          const entry = (id: number, status: string, extra = {}) => ({ status, score: 8, progress: 5, startedAt: { year: 2026, month: 1, day: 2 }, completedAt: { year: 2025, month: 1, day: 1 }, notes: " good ", media: m(id), ...extra });
          if (v.u === "nobody") { res.statusCode = 404; res.end('{"data":null}'); return; }
          const data = { MediaListCollection: { lists: v.t === "ANIME" ? [{ entries: [entry(1, "CURRENT"), entry(3, "PAUSED")] }, { entries: [entry(1, "CURRENT")] }] : v.u === "reader" ? [{ entries: [read(21, "MANGA", "JP"), read(22, "MANGA", "KR"), read(23, "MANGA", "CN"), read(24, "NOVEL", "JP"), read(25, "NOVEL", "KR")] }] : [] } };
          res.end(JSON.stringify({ data }));
        });
      });
      await new Promise<void>((done) => anilist.listen(0, "127.0.0.1", done));
      anilist.unref();
      if (usePglite) bundle = buildBundle(mkdtempSync(join(tmpdir(), "atlas-bundle-")));
      server = spawn(
        process.execPath,
        bundle ? [join(bundle, "server.js")] : [join(process.cwd(), "node_modules/next/dist/bin/next"), nextCommand, "-p", String(port)],
        {
          cwd: bundle ?? process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: isolatedDatabaseUrl,
            ...(usePglite ? { DATABASE_POOL_MAX: "1", PORT: String(port), HOSTNAME: "127.0.0.1" } : {}),
            TOTP_ENCRYPTION_KEY: integrationTotpKey,
            ANILIST_URL: `http://127.0.0.1:${(anilist.address() as AddressInfo).port}/`,
            NEXT_TELEMETRY_DISABLED: "1",
          },
          stdio: process.env.ATLAS_INTEGRATION_LOG ? "inherit" : "ignore",
        },
      );
      await waitForServer();

      const noteId = randomUUID();
      const journalId = randomUUID();
      const decisionId = randomUUID();
      const tagId = randomUUID();
      await sql`
        insert into notes (id, user_id, title, body_md, kind)
        values (${noteId}, ${userId}, 'Export note', 'Portable context', 'note')
      `;
      await sql`
        insert into notes (id, user_id, title, body_md, kind, date)
        values (${journalId}, ${userId}, 'Private journal', 'Keep this opt-in', 'journal', '2026-09-30')
      `;
      await sql`
        insert into decisions (id, user_id, question, choice, decided_on)
        values (${decisionId}, ${userId}, 'What to export?', 'Use a versioned package', '2026-09-30')
      `;
      await sql`
        insert into note_links (id, source_note_id, target_note_id, target_title_raw)
        values (${randomUUID()}, ${noteId}, ${journalId}, 'Private journal')
      `;
      await sql`
        insert into tags (id, user_id, name)
        values (${tagId}, ${userId}, 'private')
      `;
      await sql`
        insert into taggings (id, tag_id, entity_type, entity_id)
        values (${randomUUID()}, ${tagId}, 'note', ${journalId})
      `;
      type ContextPackage = {
        schemaVersion: number;
        options: { includeJournals: boolean };
        data: {
          notes: { id: string }[];
          decisions: { id: string }[];
          noteLinks: { targetNoteId: string | null }[];
          taggings: { entityId: string }[];
        };
      };
      const defaultExport = await fetch(`${baseUrl}/api/export?format=json`, { headers: { cookie } });
      assert.equal(defaultExport.status, 200);
      assert.match(defaultExport.headers.get("content-type") ?? "", /^application\/json/);
      assert.equal(defaultExport.headers.get("cache-control"), "no-store");
      const defaultPackage = await defaultExport.json() as ContextPackage;
      assert.equal(defaultPackage.schemaVersion, 1);
      assert.equal(defaultPackage.options.includeJournals, false);
      assert.deepEqual(defaultPackage.data.notes.map((note) => note.id), [noteId]);
      assert.deepEqual(defaultPackage.data.decisions.map((decision) => decision.id), [decisionId]);
      assert.deepEqual(defaultPackage.data.noteLinks, []);
      assert.deepEqual(defaultPackage.data.taggings, []);

      const journalExport = await fetch(`${baseUrl}/api/export?format=json&includeJournals=true`, {
        headers: { cookie },
      });
      const journalPackage = await journalExport.json() as ContextPackage;
      assert.equal(journalPackage.options.includeJournals, true);
      assert.deepEqual(new Set(journalPackage.data.notes.map((note) => note.id)), new Set([noteId, journalId]));
      assert.deepEqual(journalPackage.data.noteLinks.map((link) => link.targetNoteId), [journalId]);
      assert.deepEqual(journalPackage.data.taggings.map((tagging) => tagging.entityId), [journalId]);

      // Break habits: validation, idempotent slips, ownership, XP isolation, export opt-in.
      const badBreak = await request("/api/habits", {
        method: "POST",
        body: JSON.stringify({ name: "No cap", kind: "break", breakMode: "limit", schedule: { kind: "daily" } }),
      });
      assert.equal(badBreak.response.status, 400);
      const breakHabitId = randomUUID();
      const createBreak = await request("/api/habits", {
        method: "POST",
        body: JSON.stringify({
          id: breakHabitId, name: "Coffee", kind: "break", breakMode: "limit", dailyCap: 2,
          schedule: { kind: "daily" },
        }),
      });
      assert.equal(createBreak.response.status, 201);
      // Pages that aggregate habits must render with a break habit present, and a
      // goal cannot be pointed at one (it has no completion logs to derive from).
      for (const path of ["/habits", `/habits/${breakHabitId}`, "/stats", "/goals/new"]) {
        const page = await fetch(`${baseUrl}${path}`, { headers: { cookie } });
        assert.equal(page.status, 200, `${path} must render with a break habit`);
      }
      const goalPayload = {
        title: "Goal", targetValue: 5, startsOn: "2026-09-01", direction: "increase",
        sourceType: "habit", aggregation: "count",
      };
      const goalOnBreak = await request("/api/goals", {
        method: "POST",
        body: JSON.stringify({ ...goalPayload, sourceId: breakHabitId }),
      });
      assert.equal(goalOnBreak.response.status, 404);
      // Control: the identical payload against a build habit is accepted, so the
      // 404 above is the break-habit rule and not a malformed request.
      const buildHabitId = randomUUID();
      const createBuild = await request("/api/habits", {
        method: "POST",
        body: JSON.stringify({ id: buildHabitId, name: "Read", kind: "build", schedule: { kind: "daily" } }),
      });
      assert.equal(createBuild.response.status, 201);
      const goalOnBuild = await request("/api/goals", {
        method: "POST",
        body: JSON.stringify({ ...goalPayload, sourceId: buildHabitId }),
      });
      assert.equal(goalOnBuild.response.status, 201);
      const [xpBefore] = await sql<{ n: number }[]>`select count(*)::int as n from xp_events where user_id = ${userId}`;
      const slipId = randomUUID();
      const slipBody = JSON.stringify({
        id: slipId, habitId: breakHabitId, date: "2026-09-29", note: "Long afternoon", trigger: "tired",
      });
      const firstSlip = await request("/api/habits/slip", { method: "POST", body: slipBody });
      assert.equal(firstSlip.response.status, 201);
      const replaySlip = await request("/api/habits/slip", { method: "POST", body: slipBody });
      assert.equal(replaySlip.response.status, 200);
      const noNote = await request("/api/habits/slip", {
        method: "POST",
        body: JSON.stringify({ id: randomUUID(), habitId: breakHabitId, date: "2026-09-29", note: "  " }),
      });
      assert.equal(noNote.response.status, 400);
      const futureSlip = await request("/api/habits/slip", {
        method: "POST",
        body: JSON.stringify({ id: randomUUID(), habitId: breakHabitId, date: "2999-01-01", note: "x" }),
      });
      assert.equal(futureSlip.response.status, 400);
      const missingHabit = await request("/api/habits/slip", {
        method: "POST",
        body: JSON.stringify({ id: randomUUID(), habitId: randomUUID(), date: "2026-09-29", note: "x" }),
      });
      assert.equal(missingHabit.response.status, 404);
      const [slipCount] = await sql<{ n: number }[]>`select count(*)::int as n from habit_slips where habit_id = ${breakHabitId}`;
      assert.equal(slipCount?.n, 1);
      const [xpAfter] = await sql<{ n: number }[]>`select count(*)::int as n from xp_events where user_id = ${userId}`;
      assert.equal(xpAfter?.n, xpBefore?.n);
      const habitXpLog = await request("/api/habits/log", {
        method: "POST",
        body: JSON.stringify({ habitId: breakHabitId, date: "2026-09-29", value: 1 }),
      });
      assert.ok(habitXpLog.response.status >= 400 && habitXpLog.response.status < 500);
      type SlipPackage = { data: { habitSlips: { id: string }[] } };
      const noSlipExport = await (await fetch(`${baseUrl}/api/export?format=json`, { headers: { cookie } })).json() as SlipPackage;
      assert.deepEqual(noSlipExport.data.habitSlips, []);
      const slipExport = await (await fetch(`${baseUrl}/api/export?format=json&includeJournals=true`, { headers: { cookie } })).json() as SlipPackage;
      assert.deepEqual(slipExport.data.habitSlips.map((slip) => slip.id), [slipId]);

      // Goal cadence, weekly check-ins and milestones.
      const [{ week }] = await sql<{ week: string }[]>`
        select date_trunc('week', now() at time zone timezone)::date::text as week from users where id = ${userId}
      `;
      const cadenceGoalId = randomUUID();
      const cadenceGoal = { id: cadenceGoalId, title: "Read 3x a week", targetValue: 30, startsOn: "2026-09-01", direction: "increase", sourceType: "habit", sourceId: buildHabitId, aggregation: "count" };
      const withCadence = await request("/api/goals", { method: "POST", body: JSON.stringify({ ...cadenceGoal, cadence: "weekly", cadenceTarget: 3 }) });
      assert.equal(withCadence.response.status, 201);
      const cadenceNoTarget = await request("/api/goals", { method: "POST", body: JSON.stringify({ ...cadenceGoal, id: randomUUID(), cadence: "weekly" }) });
      assert.equal(cadenceNoTarget.response.status, 400);
      const cadenceOnStreak = await request("/api/goals", { method: "POST", body: JSON.stringify({ ...cadenceGoal, id: randomUUID(), aggregation: "streak", cadence: "weekly", cadenceTarget: 3 }) });
      assert.equal(cadenceOnStreak.response.status, 400);
      // The database refuses an inconsistent cadence even if a route had a bug.
      await assert.rejects(sql`update goals set cadence = 'weekly', cadence_target = null where id = ${cadenceGoalId}`);
      // Same rule for break habits: a limit habit must have a cap, in the database too.
      await assert.rejects(sql`update habits set break_mode = 'limit', daily_cap = null where id = ${breakHabitId}`);
      await assert.rejects(sql`update habits set kind = 'build' where id = ${breakHabitId}`);

      const checkinUrl = `/api/goals/${cadenceGoalId}/checkins`;
      const checkin = (body: Record<string, unknown>, url = checkinUrl) => request(url, { method: "POST", body: JSON.stringify(body) });
      assert.equal((await checkin({ weekStart: week, confidence: 6 })).response.status, 400);
      assert.equal((await checkin({ weekStart: week, confidence: 0 })).response.status, 400);
      const notMonday = await sql<{ d: string }[]>`select (${week}::date + 1)::text as d`;
      assert.equal((await checkin({ weekStart: notMonday[0].d, confidence: 3 })).response.status, 400);
      const futureWeek = await sql<{ d: string }[]>`select (${week}::date + 7)::text as d`;
      assert.equal((await checkin({ weekStart: futureWeek[0].d, confidence: 3 })).response.status, 400);
      assert.equal((await checkin({ weekStart: week, confidence: 3 }, `/api/goals/${randomUUID()}/checkins`)).response.status, 404);
      assert.equal((await checkin({ weekStart: week, confidence: 3, note: "x".repeat(2_001) })).response.status, 400);
      assert.equal((await checkin({ weekStart: week, confidence: 3, feeling: "steady", blockers: "late nights", note: "private reflection" })).response.status, 200);
      assert.equal((await checkin({ weekStart: week, confidence: 4 })).response.status, 200);
      const checkinRows = await sql<{ confidence: number }[]>`select confidence from goal_checkins where goal_id = ${cadenceGoalId}`;
      assert.deepEqual(checkinRows.map((row) => row.confidence), [4], "saving the same week again edits it instead of duplicating");
      await assert.rejects(sql`insert into goal_checkins (goal_id, week_start, confidence) values (${cadenceGoalId}, '2020-01-06', 9)`);

      const milestoneId = randomUUID();
      const milestoneUrl = `/api/goals/${cadenceGoalId}/milestones`;
      const milestoneBody = JSON.stringify({ id: milestoneId, title: "First 10 hours", dueOn: "2026-10-31" });
      assert.equal((await request(milestoneUrl, { method: "POST", body: milestoneBody })).response.status, 201);
      assert.equal((await request(milestoneUrl, { method: "POST", body: milestoneBody })).response.status, 200);
      assert.equal((await request(milestoneUrl, { method: "POST", body: JSON.stringify({ title: " ", dueOn: "2026-10-31" }) })).response.status, 400);
      assert.equal((await request(`/api/goals/${randomUUID()}/milestones`, { method: "POST", body: milestoneBody })).response.status, 404);
      const [milestoneCount] = await sql<{ n: number }[]>`select count(*)::int as n from goal_milestones where goal_id = ${cadenceGoalId}`;
      assert.equal(milestoneCount?.n, 1);
      const itemUrl = `${milestoneUrl}/${milestoneId}`;
      assert.equal((await request(itemUrl, { method: "PATCH", body: JSON.stringify({ done: true }) })).response.status, 200);
      const [doneRow] = await sql<{ done: boolean }[]>`select done_on is not null as done from goal_milestones where id = ${milestoneId}`;
      assert.equal(doneRow?.done, true);
      assert.equal((await request(itemUrl, { method: "PATCH", body: JSON.stringify({}) })).response.status, 400);
      assert.equal((await request(`/api/goals/${cadenceGoalId}/milestones/${randomUUID()}`, { method: "PATCH", body: JSON.stringify({ done: false }) })).response.status, 404);
      const goalsPage = await fetch(`${baseUrl}/goals`, { headers: { cookie } });
      assert.equal(goalsPage.status, 200);
      const goalsHtml = await goalsPage.text();
      assert.match(goalsHtml, /Read 3x a week/);
      assert.match(goalsHtml, /First 10 hours/);
      const goalExportDefault = await (await fetch(`${baseUrl}/api/export?format=json`, { headers: { cookie } })).json() as { data: { goalCheckins: unknown[]; goalMilestones: unknown[] } };
      assert.deepEqual(goalExportDefault.data.goalCheckins, []);
      assert.equal(goalExportDefault.data.goalMilestones.length, 1);
      const goalExportFull = await (await fetch(`${baseUrl}/api/export?format=json&includeJournals=true`, { headers: { cookie } })).json() as { data: { goalCheckins: unknown[] } };
      assert.equal(goalExportFull.data.goalCheckins.length, 1);
      assert.equal((await request(itemUrl, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(itemUrl, { method: "DELETE" })).response.status, 404);

      const csvExport = await fetch(`${baseUrl}/api/export?format=csv`, { headers: { cookie } });
      assert.equal(csvExport.status, 200);
      assert.match(csvExport.headers.get("content-type") ?? "", /^text\/csv/);
      const csvBody = await csvExport.text();
      assert.match(csvBody, /Export note/);
      assert.doesNotMatch(csvBody, /Private journal/);

      const malformedClientId = "------------------------------------";
      const habit = await request("/api/habits", {
        method: "POST",
        body: JSON.stringify({
          id: malformedClientId,
          name: "Audit habit",
          schedule: { kind: "daily" },
          targetValue: 1,
          difficulty: "easy",
        }),
      });
      assert.equal(habit.response.status, 201);
      assertUuid(habit.body?.id);
      assert.notEqual(habit.body?.id, malformedClientId);

      const invalidHabitPath = await request("/api/habits/not-a-uuid", {
        method: "PATCH",
        body: JSON.stringify({
          name: "Audit habit",
          schedule: { kind: "daily" },
          targetValue: 1,
          difficulty: "easy",
        }),
      });
      assert.equal(invalidHabitPath.response.status, 404);

      // Reminders: validation, ownership, derived due-ness and skip-if-done.
      const rid = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b61";
      const dailyBody = JSON.stringify({ id: rid, kind: "daily", title: "Plan the day", timeOfDay: "00:00" });
      assert.equal((await request("/api/reminders", { method: "POST", body: dailyBody })).response.status, 201);
      const replay = await request("/api/reminders", { method: "POST", body: dailyBody });
      assert.equal(replay.response.status, 200);
      assert.equal(replay.body?.replayed, true);
      assert.equal((await request("/api/reminders", { method: "POST", body: JSON.stringify({ kind: "daily", title: "x", timeOfDay: "25:00" }) })).response.status, 400);
      const ghost = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b99";
      assert.equal((await request("/api/reminders", { method: "POST", body: JSON.stringify({ kind: "habit", habitId: ghost, timeOfDay: "08:00" }) })).response.status, 404);
      assert.equal((await request("/api/reminders", { method: "POST", body: JSON.stringify({ kind: "task", taskId: ghost, timeOfDay: "08:00" }) })).response.status, 404);
      await assert.rejects(
        sql`insert into reminders (user_id, kind, time_of_day) values (${userId}, 'daily', '08:00')`,
        "a daily reminder with no title must violate the CHECK",
      );
      const habitReminder = await request("/api/reminders", { method: "POST", body: JSON.stringify({ kind: "habit", habitId: habit.body?.id, timeOfDay: "00:00" }) });
      assert.equal(habitReminder.response.status, 201);
      const dueIds = async () => {
        const r = await request("/api/reminders/due");
        return { ids: ((r.body?.due ?? []) as { id: string }[]).map((d) => d.id), today: r.body?.today as string };
      };
      let due = await dueIds();
      assert.ok(due.ids.includes(rid) && due.ids.includes(habitReminder.body?.id as string));
      await sql`insert into habit_logs (habit_id, date) values (${habit.body?.id as string}, ${due.today})`;
      due = await dueIds();
      assert.ok(due.ids.includes(rid), "daily nudge stays due");
      assert.ok(!due.ids.includes(habitReminder.body?.id as string), "logged habit silences its reminder");
      assert.equal((await request(`/api/reminders/${rid}`, { method: "PATCH", body: JSON.stringify({ enabled: false }) })).response.status, 200);
      assert.ok(!(await dueIds()).ids.includes(rid), "paused reminder is not due");
      assert.equal((await request(`/api/reminders/${rid}`, { method: "PATCH", body: JSON.stringify({ weekdays: [5, 1], timeOfDay: "00:01" }) })).response.status, 200);
      const daysOf = async () => (await sql`select weekdays, time_of_day from reminders where id = ${rid}`)[0];
      assert.deepEqual(await daysOf(), { weekdays: [1, 5], time_of_day: "00:01" });
      assert.equal((await request(`/api/reminders/${rid}`, { method: "PATCH", body: JSON.stringify({ weekdays: [0, 1, 2, 3, 4, 5, 6] }) })).response.status, 200);
      assert.equal((await daysOf()).weekdays, null, "all seven is every day again");
      // A repeating task's reminder goes on to the next one, or it would only ever come once.
      const repeating = await request("/api/tasks", { method: "POST", body: JSON.stringify({ title: "Water plants", scheduledFor: due.today, recurrenceRule: "FREQ=DAILY" }) });
      assert.equal(repeating.response.status, 201);
      const taskReminder = await request("/api/reminders", { method: "POST", body: JSON.stringify({ kind: "task", taskId: repeating.body?.id, timeOfDay: "08:00" }) });
      assert.equal(taskReminder.response.status, 201);
      assert.equal((await request(`/api/tasks/${repeating.body?.id}/complete`, { method: "POST" })).response.status, 200);
      const [moved] = await sql`select t.scheduled_for::text as day, t.status from reminders r join tasks t on t.id = r.task_id where r.id = ${taskReminder.body?.id as string}`;
      assert.ok(moved.status === "todo" && moved.day > due.today, "the reminder is about the next one");
      assert.equal((await request(`/api/tasks/${repeating.body?.id}/complete?undo=1`, { method: "POST" })).response.status, 200);
      const [back] = await sql`select task_id from reminders where id = ${taskReminder.body?.id as string}`;
      assert.equal(back.task_id, repeating.body?.id, "undoing the tick brings the reminder back");
      // Deleting the first of a series leaves the rest, still tied together.
      assert.equal((await request(`/api/tasks/${repeating.body?.id}/complete`, { method: "POST" })).response.status, 200);
      const [second] = await sql`select id from tasks where parent_task_id = ${repeating.body?.id as string}`;
      assert.equal((await request(`/api/tasks/${second.id}/complete`, { method: "POST" })).response.status, 200);
      assert.equal((await request(`/api/tasks/${repeating.body?.id}`, { method: "DELETE" })).response.status, 200);
      const series = await sql`select id, parent_task_id, status from tasks where user_id = ${userId} and title = 'Water plants' order by scheduled_for`;
      assert.deepEqual(series.map((t) => [t.parent_task_id, t.status]), [[null, "done"], [second.id, "todo"]], "the finished repeat and the next one stay");
      await sql`delete from xp_events where source_id in (${repeating.body?.id as string}, ${second.id})`;
      await sql`delete from tasks where user_id = ${userId} and title = 'Water plants'`; // later counts start clean
      assert.equal((await fetch(`${baseUrl}/api/reminders/due`)).status, 401);
      assert.equal((await request("/api/reminders/not-a-uuid", { method: "DELETE" })).response.status, 404);
      assert.equal((await request(`/api/reminders/${rid}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/reminders/${rid}`, { method: "DELETE" })).response.status, 404);
      assert.equal((await request("/settings/reminders")).response.status, 200);

      // Bank CSV import, budgets, predictor.
      const [acct] = await sql`insert into accounts (user_id, name, type) values (${userId}, 'Imp', 'checking') returning id`;
      const [other] = await sql`insert into users (email, password_hash) values ('other-imp@example.test', 'x') returning id`;
      const [foreign] = await sql`insert into accounts (user_id, name, type) values (${other.id}, 'Theirs', 'checking') returning id`;
      const stmt = [
        { date: "2026-11-03", amountMinor: -25000, payee: "Swiggy" },
        { date: "2026-11-03", amountMinor: -25000, payee: "Swiggy" },
        { date: "2026-11-04", amountMinor: 5000000, payee: "Salary" },
      ];
      const imp = (accountId: string, rows: unknown) => request("/api/finance/import", { method: "POST", body: JSON.stringify({ accountId, filename: "s.csv", rows }) });
      const first = await imp(acct.id, stmt);
      assert.deepEqual([first.body?.imported, first.body?.duplicates], [3, 0], "identical same-day purchases both land");
      const again = await imp(acct.id, stmt);
      assert.deepEqual([again.body?.imported, again.body?.duplicates], [0, 3], "re-import adds nothing");
      const [{ txs }] = await sql`select count(*)::int as txs from transactions where account_id = ${acct.id} and source = 'csv'`;
      assert.equal(txs, 3);
      assert.equal((await imp(foreign.id, stmt)).response.status, 404);
      assert.equal((await imp(acct.id, [{ date: "nope", amountMinor: 1, payee: "" }])).response.status, 400);
      assert.equal((await imp(acct.id, [{ date: "2026-11-05", amountMinor: 0, payee: "" }])).response.status, 400);
      assert.equal((await fetch(`${baseUrl}/api/finance/import`, { method: "POST", body: "{not json" , headers: { cookie } })).status, 400);
      const [cat] = await sql`insert into categories (user_id, name, kind) values (${userId}, 'Food out', 'expense') returning id`;
      const [inc] = await sql`insert into categories (user_id, name, kind) values (${userId}, 'Pay', 'income') returning id`;
      const put = (categoryId: string, amountMinor: number) => request("/api/finance/budgets", { method: "PUT", body: JSON.stringify({ categoryId, amountMinor }) });
      assert.equal((await put(cat.id, 100000)).response.status, 200);
      assert.equal((await put(cat.id, 120000)).response.status, 200);
      const [{ nb, amt }] = await sql`select count(*)::int as nb, max(amount_minor)::int as amt from budgets where category_id = ${cat.id}`;
      assert.deepEqual([nb, amt], [1, 120000], "setting a budget twice keeps one row");
      assert.equal((await put(inc.id, 1000)).response.status, 404, "income categories can't be budgeted");
      assert.equal((await put(cat.id, 0)).response.status, 400);
      for (const path of ["/finance/budgets", "/finance/predictor", "/finance/import"]) {
        assert.equal((await fetch(`${baseUrl}${path}`, { headers: { cookie } })).status, 200, path);
      }
      const [{ bid }] = await sql`select id as bid from budgets where category_id = ${cat.id}`;
      assert.equal((await request(`/api/finance/budgets/${bid}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/finance/budgets/${bid}`, { method: "DELETE" })).response.status, 404);

      // Measures: create, replayed create, duplicate name, upsert points, ownership.
      const sid = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b70";
      const mk = (name: string, id?: string) => request("/api/metrics", { method: "POST", body: JSON.stringify({ id, name, unit: "kg" }) });
      assert.equal((await mk("Body weight", sid)).response.status, 201);
      assert.equal((await mk("Body weight", sid)).body?.replayed, true);
      assert.equal((await mk("body  weight")).response.status, 409, "same key, different id");
      const pts = (points: unknown) => request(`/api/metrics/${sid}/points`, { method: "POST", body: JSON.stringify({ points }) });
      assert.equal((await pts([{ date: "2026-12-01", value: 71.5 }, { date: "2026-12-01", value: 71.2 }, { date: "2026-12-02", value: 71 }])).body?.saved, 2);
      assert.equal((await pts([{ date: "2026-12-02", value: 70.8 }])).response.status, 200);
      const rowsNow = await sql`select date::text as d, value::float as v from metric_points where series_id = ${sid} order by date`;
      assert.deepEqual(rowsNow.map((r) => [r.d, r.v]), [["2026-12-01", 71.2], ["2026-12-02", 70.8]]);
      assert.equal((await pts([{ date: "2026-13-40", value: 1 }])).response.status, 400);
      assert.equal((await pts([])).response.status, 400);
      const [otherSeries] = await sql`insert into metric_series (user_id, key, name) values (${other.id}, 'theirs', 'Theirs') returning id`;
      assert.equal((await request(`/api/metrics/${otherSeries.id}/points`, { method: "POST", body: JSON.stringify({ points: [{ date: "2026-12-01", value: 1 }] }) })).response.status, 404);
      assert.equal((await request(`/api/metrics/${sid}/points`, { method: "DELETE", body: JSON.stringify({ date: "2026-12-01" }) })).response.status, 200);
      assert.equal((await request(`/api/metrics/${sid}/points`, { method: "DELETE", body: JSON.stringify({ date: "2026-12-01" }) })).response.status, 404);
      assert.equal((await request(`/api/metrics/${sid}`, { method: "PATCH", body: JSON.stringify({ archived: true }) })).response.status, 200);
      for (const path of ["/metrics", `/metrics/${sid}`]) assert.equal((await fetch(`${baseUrl}${path}`, { headers: { cookie } })).status, 200, path);
      assert.equal((await fetch(`${baseUrl}/metrics/${otherSeries.id}`, { headers: { cookie } })).status, 404, "another user's series is not viewable");

      // Media log: status stamps dates, validation, DB constraints, ownership.
      const mid = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b80";
      const media = (id: string | undefined, extra: object = {}) => request("/api/media", { method: "POST", body: JSON.stringify({ id, kind: "anime", title: "Frieren", ...extra }) });
      assert.equal((await media(mid)).response.status, 201);
      assert.equal((await media(mid)).body?.replayed, true);
      assert.equal((await media(undefined, { rating: 11 })).response.status, 400);
      assert.equal((await media(undefined, { startedOn: "2026-02-02", finishedOn: "2026-02-01" })).response.status, 400);
      assert.equal((await request(`/api/media/${mid}`, { method: "PATCH", body: JSON.stringify({ status: "completed", rating: 9 }) })).response.status, 200);
      const [m1] = await sql`select status, rating, started_on::text as s, finished_on::text as f from media_items where id = ${mid}`;
      assert.equal(m1.status, "completed");
      assert.ok(m1.s && m1.f, "completing stamps start and finish dates");
      assert.equal((await request(`/api/media/${mid}`, { method: "PATCH", body: JSON.stringify({ startedOn: "2999-01-01" }) })).response.status, 400, "start after finish is rejected");
      assert.equal((await request(`/api/media/${mid}`, { method: "PATCH", body: JSON.stringify({ rating: null }) })).response.status, 200);
      await assert.rejects(sql`update media_items set rating = 0 where id = ${mid}`, "rating CHECK");
      const [theirs] = await sql`insert into media_items (user_id, kind, title) values (${other.id}, 'movie', 'Theirs') returning id`;
      assert.equal((await request(`/api/media/${theirs.id}`, { method: "PATCH", body: JSON.stringify({ rating: 5 }) })).response.status, 404);
      assert.equal((await request(`/api/media/${theirs.id}`, { method: "DELETE" })).response.status, 404);
      assert.equal((await fetch(`${baseUrl}/media`, { headers: { cookie } })).status, 200);
      assert.equal((await request(`/api/media/${mid}`, { method: "DELETE" })).response.status, 200);

      // Ideas, hobbies, meditation.
      const idea = await request("/api/ideas", { method: "POST", body: JSON.stringify({ title: "App for X" }) });
      assert.equal(idea.response.status, 201);
      assert.equal((await request("/api/ideas", { method: "POST", body: JSON.stringify({ title: " " }) })).response.status, 400);
      assert.equal((await request(`/api/ideas/${idea.body?.id}`, { method: "PATCH", body: JSON.stringify({ status: "exploring" }) })).response.status, 200);
      assert.equal((await request(`/api/ideas/${idea.body?.id}`, { method: "PATCH", body: JSON.stringify({ status: "bogus" }) })).response.status, 400);
      const [theirIdea] = await sql`insert into ideas (user_id, title) values (${other.id}, 'x') returning id`;
      assert.equal((await request(`/api/ideas/${theirIdea.id}`, { method: "DELETE" })).response.status, 404);
      const hob = await request("/api/hobbies", { method: "POST", body: JSON.stringify({ name: "Chess" }) });
      assert.equal(hob.response.status, 201);
      assert.equal((await request("/api/hobbies", { method: "POST", body: JSON.stringify({ name: "chess" }) })).response.status, 409, "hobby names are unique ignoring case");
      const sess = (body: object) => request(`/api/hobbies/${hob.body?.id}/sessions`, { method: "POST", body: JSON.stringify(body) });
      assert.equal((await sess({ date: "2026-12-01" })).response.status, 201, "minutes are optional");
      assert.equal((await sess({ date: "2026-12-01", minutes: 0 })).response.status, 400);
      const [theirHobby] = await sql`insert into hobbies (user_id, name) values (${other.id}, 'Theirs') returning id`;
      assert.equal((await request(`/api/hobbies/${theirHobby.id}/sessions`, { method: "POST", body: JSON.stringify({ date: "2026-12-01" }) })).response.status, 404);
      await assert.rejects(sql`insert into hobby_sessions (hobby_id, date, minutes) values (${hob.body?.id as string}, '2026-12-01', 0)`, "minutes CHECK");
      const med = await request("/api/meditation", { method: "POST", body: JSON.stringify({ date: "2026-12-02", minutes: 10, kind: "breath", note: "private reflection xyz" }) });
      assert.equal(med.response.status, 201);
      assert.equal((await request("/api/meditation", { method: "POST", body: JSON.stringify({ date: "2026-12-02", minutes: 0 }) })).response.status, 400);
      await assert.rejects(sql`insert into meditation_sessions (user_id, date, minutes) values (${userId}, '2026-12-02', -5)`, "minutes CHECK");
      const medDefault = JSON.stringify(await (await fetch(`${baseUrl}/api/export?format=json`, { headers: { cookie } })).json());
      assert.ok(!medDefault.includes("private reflection xyz"), "meditation notes stay out of the default export");
      const medFull = JSON.stringify(await (await fetch(`${baseUrl}/api/export?format=json&includeJournals=true`, { headers: { cookie } })).json());
      assert.ok(medFull.includes("private reflection xyz"));
      for (const path of ["/ideas", "/hobbies", "/meditation"]) assert.equal((await fetch(`${baseUrl}${path}`, { headers: { cookie } })).status, 200, path);
      assert.equal((await request(`/api/meditation/${med.body?.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/meditation/${med.body?.id}`, { method: "DELETE" })).response.status, 404);

      // Photos and voice notes: stored in the database, validated by bytes, owned, replaceable.
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
      const upload = (path: string, fields: Record<string, string>, file: Buffer | null, type = "application/octet-stream") => {
        const body = new FormData();
        for (const [k, v] of Object.entries(fields)) body.set(k, v);
        if (file) body.set("file", new Blob([new Uint8Array(file)], { type }), "x");
        return fetch(`${baseUrl}${path}`, { method: "POST", body, headers: { cookie } });
      };
      const p1 = await upload("/api/photos", { date: "2026-12-01", series: "face" }, png, "image/png");
      assert.equal(p1.status, 201);
      const p1b = await p1.json() as { id: string; fileId: string };
      const p2 = await upload("/api/photos", { date: "2026-12-01", series: " FACE " }, png, "image/png");
      assert.equal(p2.status, 201, "same day and set replaces, whatever the capitals");
      const [{ photoRows, fileRows }] = await sql`select (select count(*)::int from daily_photos where user_id = ${userId} and date = '2026-12-01') as "photoRows", (select count(*)::int from files where id = ${p1b.fileId}) as "fileRows"`;
      assert.deepEqual([photoRows, fileRows], [1, 0], "one photo a day in a set, old file removed");
      {
        const kept = async (date: string) => (await sql`select coalesce(series, '-') || case when candid then ' candid' else '' end as place from daily_photos where user_id = ${userId} and date = ${date} order by 1`).map((r) => r.place);
        const add = async (fields: Record<string, string>) => { const res = await upload("/api/photos", fields, png, "image/png"); return { status: res.status, body: await res.json() as { id: string; fileId: string } }; };
        const life = async () => (await sql`select count(distinct date)::int as days, count(*)::int as photos from daily_photos where user_id = ${userId}`)[0];
        const day = "2026-11-10", xp = async () => (await request("/api/habits/today")).body?.progression as { totalXp: number };
        const start = await xp();
        await add({ date: day });
        const levels = await xp();
        assert.equal(levels.totalXp - start.totalXp, 3);
        await add({ date: day, series: "Room" }); await add({ date: day, series: "everyday" });
        assert.deepEqual(await kept(day), ["-", "Room"], "two sets on one day; no name is Everyday");
        for (let i = 0; i < 3; i++) assert.equal((await add({ date: day, candid: "true", series: "ignored" })).status, 201);
        assert.deepEqual(await kept(day), ["- candid", "- candid", "- candid", "-", "Room"].sort(), "any number of candid ones, in no set");
        assert.deepEqual(await xp(), levels, "a day counts once, however many photos");
        const { days, photos } = await life(); assert.ok(photos > days);

        // The same photo sent again is stored once, and its details may have changed by then.
        const id = randomUUID(), again = { id, date: "2026-11-11", candid: "true" };
        const [{ before }] = await sql`select count(*)::int as before from files`;
        const twice = await Promise.all([add(again), add(again)]);
        assert.deepEqual(twice.map((r) => [r.status, r.body.id]), [[201, id], [201, id]]);
        await add({ ...again, candid: "false", series: "Room" });
        assert.deepEqual(await kept("2026-11-11"), ["Room"], "moved, not copied");
        assert.equal((await sql`select count(*)::int as after from files`)[0].after - before, 1, "no duplicate or orphaned files");

        const moving = await add({ date: day, series: "Plant" });
        assert.equal((await request(`/api/photos/${moving.body.id}`, { method: "PATCH", body: JSON.stringify({ series: "room" }) })).response.status, 409, "that set has its photo for the day");
        await assert.rejects(sql`insert into daily_photos (user_id, file_id, date, series) values (${userId}, ${moving.body.fileId}, ${day}, 'EVERYDAY')`, "one a day in a set, in the database too");

        const [theirs] = await sql`insert into files (user_id, kind, mime, size_bytes) values (${other.id}, 'photo', 'image/png', 1) returning id`;
        const [theirPhoto] = await sql`insert into daily_photos (user_id, file_id, date, series) values (${other.id}, ${theirs.id}, ${day}, 'Secret set') returning id`;
        assert.equal((await add({ id: theirPhoto.id, date: day })).status, 409, "an id can't reach another user's photo");
        assert.equal((await request(`/api/photos/${theirPhoto.id}`, { method: "PATCH", body: JSON.stringify({ series: "mine" }) })).response.status, 404);
        assert.equal((await request(`/api/photos/${theirPhoto.id}`, { method: "DELETE" })).response.status, 404);
        assert.equal((await sql`select series from daily_photos where id = ${theirPhoto.id}`)[0].series, "Secret set");
        const page = await (await fetch(`${baseUrl}/photos`, { headers: { cookie } })).text();
        assert.ok(page.includes("Plant") && page.includes("Everyday") && !page.includes("Secret set"));
        const out = (await request("/api/export?format=json")).body?.data as { dailyPhotos: { candid: boolean }[] };
        assert.equal(out.dailyPhotos.filter((p) => p.candid).length, 3, "the export says which are candid");
      }
      const p2b = await p2.json() as { id: string; fileId: string };
      assert.equal((await upload("/api/photos", { date: "2026-12-02" }, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), "image/png")).status, 415, "type comes from bytes, not the claim");
      assert.equal((await upload("/api/photos", { date: "2026-12-02" }, null)).status, 400);
      assert.equal((await upload("/api/photos", { date: "nope" }, png)).status, 400);
      assert.equal((await upload("/api/photos", { date: "2026-12-02" }, Buffer.concat([png, Buffer.alloc(8_000_001)]), "image/png")).status, 413);
      const served = await fetch(`${baseUrl}/api/files/${p2b.fileId}`, { headers: { cookie } });
      assert.equal(served.status, 200);
      assert.equal(served.headers.get("content-type"), "image/png");
      assert.equal(served.headers.get("x-content-type-options"), "nosniff");
      assert.deepEqual(Buffer.from(await served.arrayBuffer()), png);
      const ranged = await fetch(`${baseUrl}/api/files/${p2b.fileId}`, { headers: { cookie, range: "bytes=0-7" } });
      assert.equal(ranged.status, 206);
      assert.equal((await ranged.arrayBuffer()).byteLength, 8);
      const etag = served.headers.get("etag")!;
      assert.match(served.headers.get("cache-control")!, /no-cache/);
      assert.equal((await fetch(`${baseUrl}/api/files/${p2b.fileId}`, { headers: { cookie, "if-none-match": etag } })).status, 304);
      for (const kept of ["", etag]) assert.equal((await fetch(`${baseUrl}/api/files/${p2b.fileId}`, { headers: { "if-none-match": kept } })).status, 401, "a kept copy is no use once signed out");
      const [theirFile] = await sql`insert into files (user_id, kind, mime, size_bytes) values (${other.id}, 'photo', 'image/png', 1) returning id`;
      await sql`insert into file_blobs (file_id, data) values (${theirFile.id}, ${png})`;
      for (const kept of ["", `"${theirFile.id}"`]) assert.equal((await fetch(`${baseUrl}/api/files/${theirFile.id}`, { headers: { cookie, "if-none-match": kept } })).status, 404, "another user's file is not served");
      assert.equal((await request(`/api/photos/${p2b.id}`, { method: "PATCH", body: JSON.stringify({ series: "desk" }) })).response.status, 200);
      const ogg = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(64)]);
      assert.equal((await upload("/api/voice-notes", { date: "2026-12-02" }, png, "audio/ogg")).status, 415, "an image is not audio");
      const v = await upload("/api/voice-notes", { date: "2026-12-02", durationSeconds: "12", title: "Gym thoughts", tags: "Gym, #idea" }, ogg, "audio/ogg");
      assert.equal(v.status, 201);
      const vb = await v.json() as { id: string };
      const [vrow] = await sql`select tags, file_id from voice_notes where id = ${vb.id}`;
      assert.deepEqual(vrow.tags, ["gym", "idea"]);
      assert.equal((await request(`/api/voice-notes/${vb.id}`, { method: "PATCH", body: JSON.stringify({ note: "typed words" }) })).response.status, 200);
      assert.equal((await request(`/api/voice-notes/${vb.id}/promote`, { method: "POST" })).response.status, 201);
      assert.equal((await request(`/api/voice-notes/${vb.id}/promote`, { method: "POST" })).response.status, 409, "promote happens once");
      const [{ ideaCount }] = await sql`select count(*)::int as "ideaCount" from ideas where user_id = ${userId} and title = 'Gym thoughts'`;
      assert.equal(ideaCount, 1);
      const exportAll = JSON.stringify(await (await fetch(`${baseUrl}/api/export?format=json`, { headers: { cookie } })).json());
      assert.ok(!exportAll.includes('"voiceNotes":[{'), "voice notes stay out of the default export");
      for (const path of ["/photos", "/photos?series=DESK", "/photos?series=none", "/voice", "/voice?tag=gym"]) assert.equal((await fetch(`${baseUrl}${path}`, { headers: { cookie } })).status, 200, path);
      assert.equal((await request(`/api/voice-notes/${vb.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/voice-notes/${vb.id}`, { method: "DELETE" })).response.status, 404);
      assert.equal((await request(`/api/photos/${p2b.id}`, { method: "DELETE" })).response.status, 200);
      const [{ leftover }] = await sql`select count(*)::int as leftover from file_blobs where file_id in (${p2b.fileId}, ${vrow.file_id})`;
      assert.equal(leftover, 0, "deleting removes the bytes too");

      // Lists: a retry adds one, only the owner gets in, and a picture goes when its item or list does.
      {
        const listId = randomUUID(), itemId = randomUUID(), at = `/api/lists/${listId}`;
        const make = (body: object) => request("/api/lists", { method: "POST", body: JSON.stringify(body) });
        const patch = (path: string, body: object) => request(path, { method: "PATCH", body: JSON.stringify(body) });
        assert.deepEqual([(await make({ id: listId, name: " Watches " })).response.status, (await make({ id: listId, name: "Watches" })).response.status, (await make({ name: " " })).response.status], [201, 200, 400]);
        const [theirList] = await sql`insert into lists (user_id, name) values (${other.id}, 'Theirs') returning id`;
        const [theirItem] = await sql`insert into list_items (list_id, title) values (${theirList.id}, 'Theirs') returning id`;
        assert.equal((await make({ id: theirList.id, name: "Mine now" })).response.status, 409);
        const add = (fields: Record<string, string>, file: Buffer | null = null, list: string = listId) => upload(`/api/lists/${list}/items`, fields, file);

        // A link Atlas must not visit is still kept, under the site's name. The stand-in server hears nothing.
        let visits = 0;
        const inside = createServer((_, res) => { visits++; res.setHeader("content-type", "text/html"); res.end("<title>Secret</title>"); });
        await new Promise<void>((done) => inside.listen(0, "127.0.0.1", done));
        for (const link of [`http://127.0.0.1:${(inside.address() as AddressInfo).port}/x`, "http://127.0.0.1/x", "http://2130706433/x", "http://[::1]/x", "http://localhost/x"]) {
          const res = await add({ text: link });
          assert.equal(res.status, 201, link);
          const [row] = await sql`select title, url, file_id from list_items where id = ${(await res.json()).id}`;
          assert.deepEqual([row.title, row.url, row.file_id], [new URL(link).hostname, new URL(link).href, null], link);
        }
        assert.equal(visits, 0, "Atlas never visits its own computer for a link");
        inside.close();
        await sql`delete from list_items where list_id = ${listId}`;

        const fileOf = async (id: string) => (await sql`select file_id from list_items where id = ${id}`)[0]?.file_id as string | null;
        const bytesLeft = async (id: string | null) => (await sql`select count(*)::int as n from files f left join file_blobs b on b.file_id = f.id where f.id = ${id}`)[0].n;
        assert.deepEqual([(await add({ id: itemId, text: "Casio F-91W", note: "Light" }, png)).status, (await add({ id: itemId, text: "Casio F-91W" }, png)).status], [201, 200], "a retry is one item");
        assert.equal((await sql`select 1 from list_items where list_id = ${listId}`).length, 1);
        assert.equal((await add({ text: " " })).status, 400);
        assert.equal((await add({ text: "x" }, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).status, 415);
        const [{ named }] = await sql`select file_id as named from list_items where id = ${itemId}`;
        assert.equal((await add({ text: "Sneaky", fileId: theirFile.id, file_id: theirFile.id })).status, 201);
        assert.equal((await sql`select file_id from list_items where title = 'Sneaky'`)[0].file_id, null, "a file is never one the browser names");
        const scriptLink = await (await add({ text: "javascript:alert(1)" })).json();
        assert.equal((await sql`select url from list_items where id = ${scriptLink.id}`)[0].url, null, "only web links are links");

        const item = `${at}/items/${itemId}`, theirItemAt = `/api/lists/${theirList.id}/items/${theirItem.id}`;
        assert.deepEqual([(await patch(item, { title: "Casio", url: "https://example.com/w", note: "" })).response.status, (await patch(item, { url: "javascript:alert(1)" })).response.status, (await patch(item, { title: " " })).response.status, (await patch(item, { fileId: theirFile.id })).response.status], [200, 400, 400, 400]);
        assert.deepEqual([(await add({ text: "x" }, null, theirList.id)).status, (await add({ text: "x" }, null, "nope")).status, (await add({ id: theirItem.id, text: "x" })).status], [404, 404, 409]);
        assert.equal((await patch(`/api/lists/${theirList.id}`, { name: "x" })).response.status, 404);
        for (const path of [theirItemAt, `${at}/items/${theirItem.id}`]) {
          assert.deepEqual([(await patch(path, { title: "x" })).response.status, (await upload(`${path}/photo`, {}, png)).status, (await request(`${path}/photo`, { method: "DELETE" })).response.status, (await request(path, { method: "DELETE" })).response.status], [404, 404, 404, 404], path);
        }
        assert.equal((await request(`/api/lists/${theirList.id}`, { method: "DELETE" })).response.status, 404);

        const page = async (path: string) => { const res = await fetch(`${baseUrl}${path}`, { headers: { cookie } }); return { status: res.status, text: await res.text() }; };
        assert.match((await page("/notes/lists")).text, new RegExp(`/api/files/${named}`));
        assert.match((await page(`/notes/lists/${listId}`)).text, /href="https:\/\/example.com\/w"[^>]*rel="noopener noreferrer"/);
        await sql`update list_items set url = 'javascript:alert(1)' where id = ${itemId}`;
        assert.doesNotMatch((await page(`/notes/lists/${listId}`)).text, /href="javascript:/, "checked again when shown");
        for (const [path, status] of [[`/notes/lists/${listId}/edit`, 200], [`/notes/lists/${listId}/items/${itemId}`, 200], [`/notes/lists/${listId}?q=casio&q=x`, 200], [`/notes/lists/${theirList.id}`, 404], [`/notes/lists/${theirList.id}/items/${theirItem.id}`, 404], ["/notes/lists/nope", 404]] as const) assert.equal((await page(path)).status, status, path);
        const out = (await request("/api/export?format=json")).body?.data as { lists: unknown[]; listItems: unknown[] };
        assert.deepEqual([out.lists.length, out.listItems.length], [1, 3]);

        assert.equal((await upload(`${item}/photo`, {}, png)).status, 200);
        const second = await fileOf(itemId);
        assert.notEqual(second, named);
        assert.equal(await bytesLeft(named), 0, "a replaced picture is deleted");
        assert.equal((await upload(`${item}/photo`, {}, Buffer.from("<script>alert(1)</script>"))).status, 415);
        assert.equal(await fileOf(itemId), second, "a refused picture leaves the old one");
        assert.equal((await request(`${item}/photo`, { method: "DELETE" })).response.status, 200);
        assert.deepEqual([await fileOf(itemId), await bytesLeft(second)], [null, 0]);
        await upload(`${item}/photo`, {}, png);
        const third = await fileOf(itemId);
        assert.deepEqual([(await request(item, { method: "DELETE" })).response.status, (await request(item, { method: "DELETE" })).response.status, await bytesLeft(third)], [200, 404, 0], "its picture goes with it");
        const last = await (await add({ text: "Seiko 5" }, png)).json(), fourth = await fileOf(last.id);
        assert.equal(await bytesLeft(fourth), 1);
        assert.deepEqual([(await request(at, { method: "DELETE" })).response.status, await bytesLeft(fourth), (await sql`select 1 from list_items where list_id = ${listId}`).length], [200, 0, 0], "a list takes its items and their pictures");
        assert.equal(await bytesLeft(theirFile.id), 1);
      }

      // Notes: tags (nested), journal mood/energy, wikilinks rendered, graph.
      const alpha = await request("/api/notes", { method: "POST", body: JSON.stringify({ title: "Alpha", bodyMd: "first", tags: "Work/Projects, #Reading" }) });
      assert.equal(alpha.response.status, 201);
      const beta = await request("/api/notes", { method: "POST", body: JSON.stringify({ title: "Beta", bodyMd: "see [[Alpha]] and [[Nowhere]]", kind: "journal", date: "2026-12-03", mood: 4, energy: 2 }) });
      assert.equal(beta.response.status, 201);
      assert.equal((await request("/api/notes", { method: "POST", body: JSON.stringify({ title: "Bad", bodyMd: "", mood: 6 }) })).response.status, 400);
      await assert.rejects(sql`update notes set mood = 9 where id = ${beta.body?.id as string}`, "mood CHECK");
      const [alphaRow] = await sql`select tags from notes where id = ${alpha.body?.id as string}`;
      assert.deepEqual(alphaRow.tags, ["work/projects", "reading"]);
      const byTag = await (await fetch(`${baseUrl}/notes?tag=work`, { headers: { cookie } })).text();
      assert.match(byTag, /Alpha/, "a parent tag finds nested tags");
      assert.doesNotMatch(await (await fetch(`${baseUrl}/notes?tag=wor`, { headers: { cookie } })).text(), /Alpha/, "a partial tag matches nothing");
      const betaPage = await (await fetch(`${baseUrl}/notes/${beta.body?.id}`, { headers: { cookie } })).text();
      assert.ok(betaPage.includes(`/notes/${alpha.body?.id}`), "resolved wikilink becomes a link");
      assert.match(betaPage, /mood 4\/5/);
      assert.match(await (await fetch(`${baseUrl}/notes/graph`, { headers: { cookie } })).text(), /Alpha/);

      // Calendar extras: who/rating, event photos, birthdays.
      const evId = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b90";
      const ev = await request("/api/events", { method: "POST", body: JSON.stringify({ id: evId, title: "Dinner", date: "2026-12-05", location: "Cafe", withWhom: "Asha, Ravi", rating: 4 }) });
      assert.equal(ev.response.status, 201);
      const [evRow] = await sql`select with_whom, rating, user_id from events where id = ${evId}`;
      assert.deepEqual([evRow.with_whom, evRow.rating], ["Asha, Ravi", 4]);
      assert.equal((await request("/api/events", { method: "POST", body: JSON.stringify({ title: "Bad", date: "2026-12-05", rating: 9 }) })).response.status, 400);
      await assert.rejects(sql`update events set rating = 0 where id = ${evId}`, "rating CHECK");
      const evp = await upload(`/api/events/${evId}/photos`, {}, png, "image/png");
      assert.equal(evp.status, 201);
      const evpb = await evp.json() as { id: string };
      assert.equal((await upload(`/api/events/${evId}/photos`, {}, Buffer.from("<script>alert(1)</script>"), "image/png")).status, 415);
      const [theirEvent] = await sql`insert into events (user_id, title, starts_at) values (${other.id}, 'Theirs', now()) returning id`;
      assert.equal((await upload(`/api/events/${theirEvent.id}/photos`, {}, png, "image/png")).status, 404);
      assert.equal((await fetch(`${baseUrl}/calendar/${evId}`, { headers: { cookie } })).status, 200);
      assert.equal((await request(`/api/events/${evId}/photos/${evpb.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/events/${evId}/photos/${evpb.id}`, { method: "DELETE" })).response.status, 404);
      // The calendar: the nearest event comes first in Coming up, and a made-up address opens the month.
      const [{ soon, later }] = await sql`select ((now() at time zone timezone)::date + 1)::text as soon, ((now() at time zone timezone)::date + 4)::text as later from users where id = ${evRow.user_id}`;
      for (const [title, date, startTime] of [["Far but all day", later, null], ["Near at noon", soon, "12:00"]]) assert.equal((await request("/api/events", { method: "POST", body: JSON.stringify({ title, date, startTime }) })).response.status, 201);
      const calendar = async (query: string) => { const res = await fetch(`${baseUrl}/calendar${query}`, { headers: { cookie } }); assert.equal(res.status, 200, query); return res.text(); };
      const month = await calendar("?view=year&date=2026-02-31"), coming = month.slice(month.indexOf('aria-label="Coming up"'));
      assert.ok(coming.indexOf("Near at noon") >= 0 && coming.indexOf("Near at noon") < coming.indexOf("Far but all day"), "the nearest event is first");
      assert.match(await calendar(`?view=week&date=${soon}`), /Near at noon.*12:00/s);
      assert.match(await calendar(`?view=day&date=${soon}`), /Tomorrow, /);
      await sql`delete from events where title in ('Far but all day', 'Near at noon')`;
      // Deleting an event must take its photo files (and bytes) with it.
      const postJson = (path: string, body: unknown) => request(path, { method: "POST", body: JSON.stringify(body) });
      const doomed = await postJson("/api/events", { title: "Doomed", date: "2026-12-06" });
      assert.equal(doomed.response.status, 201);
      assert.equal((await upload(`/api/events/${doomed.body?.id}/photos`, {}, png, "image/png")).status, 201);
      const [{ before }] = await sql`select count(*)::int as before from files where user_id = ${userId}`;
      assert.equal((await request(`/api/events/${doomed.body?.id}`, { method: "DELETE" })).response.status, 200);
      const [{ after, blobs }] = await sql`select (select count(*)::int from files where user_id = ${userId}) as after, (select count(*)::int from file_blobs where file_id not in (select id from files)) as blobs`;
      assert.equal(after, before - 1, "the event's photo file is deleted with it");
      assert.equal(blobs, 0);
      const sd = (body: object) => request("/api/special-days", { method: "POST", body: JSON.stringify(body) });
      const bday = await sd({ kind: "birthday", name: "Asha", month: 12, day: 25, year: 1990 });
      assert.equal(bday.response.status, 201);
      assert.equal((await sd({ kind: "birthday", name: "asha", month: 1, day: 1 })).response.status, 409, "same name twice");
      assert.equal((await sd({ kind: "birthday", name: "X", month: 4, day: 31 })).response.status, 400);
      assert.equal((await sd({ kind: "birthday", name: "Leap", month: 2, day: 29 })).response.status, 201);
      assert.equal((await sd({ kind: "birthday", name: "Tomorrow", month: 1, day: 1, year: 2199 })).response.status, 400, "not born yet");
      const change = (id: unknown, body: object) => request(`/api/special-days/${id}`, { method: "PATCH", body: JSON.stringify({ kind: "birthday", name: "Asha", month: 2, day: 29, year: null, ...body }) });
      assert.equal((await change(bday.body?.id, {})).response.status, 200);
      assert.equal((await change(bday.body?.id, { name: "leap" })).response.status, 409, "another one's name");
      assert.equal((await change(bday.body?.id, { year: 2001 })).response.status, 400, "2001 has no 29 February");
      assert.equal((await change("00000000-0000-4000-8000-000000000000", {})).response.status, 404);
      assert.match(await (await fetch(`${baseUrl}/calendar/special`, { headers: { cookie } })).text(), /Asha/);
      assert.equal((await fetch(`${baseUrl}/calendar`, { headers: { cookie } })).status, 200);
      assert.equal((await request(`/api/special-days/${bday.body?.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/special-days/${bday.body?.id}`, { method: "DELETE" })).response.status, 404);

      // Summary: what was done, derived periods, mood comparison, per-section isolation.
      for (const d of ["2026-11-02", "2026-11-03", "2026-11-04"]) await sql`insert into habit_logs (habit_id, date) values (${habit.body?.id as string}, ${d}) on conflict do nothing`;
      for (const [d, m] of [["2026-11-02", 5], ["2026-11-03", 5], ["2026-11-04", 5], ["2026-11-05", 2], ["2026-11-06", 2], ["2026-11-07", 2]] as const) {
        await sql`insert into notes (user_id, title, kind, date, mood) values (${userId}, ${"J " + d}, 'journal', ${d}, ${m})`;
      }
      const ov = (q: string) => fetch(`${baseUrl}/overview${q}`, { headers: { cookie } });
      for (const q of ["", "?period=month", "?period=day", "?period=year", "?period=all", "?period=toString", "?period=week&date=2026-11-03", "?period=bogus&date=garbage", "?date=2999-01-01"]) assert.equal((await ov(q)).status, 200, q);
      const novHtml = await (await ov("?period=month&date=2026-11-15")).text();
      assert.match(novHtml, /logged a habit/, "mood comparison appears with 3+ days each side");
      assert.match(novHtml, /not what caused what/);
      assert.match(novHtml.replaceAll("<!-- -->", ""), /Habits done<\/span><span[^>]*>3<\/span>/);
      assert.match(novHtml.replaceAll("<!-- -->", ""), /You logged something on \d+ of 30 days/);
      assert.match(await (await ov("?period=day&date=2025-01-01")).text(), /Nothing here yet/);
      // Goals and challenges count when Atlas shows them as done, even before anyone marks them; undated titles only in all time.
      const count = async (label: string, q: string) => (await (await ov(q)).text()).match(new RegExp(`${label}</span><span[^>]*>([^<]*)<`))?.[1];
      const goalsBefore = Number(await count("Goals reached", "?period=year&date=2024-06-01") ?? 0);
      const [ser] = await sql`insert into metric_series (user_id, key, name) values (${userId}, 'vertical_jump', 'Vertical jump') returning id`;
      await sql`insert into metric_points (series_id, date, value) values (${ser.id}, '2024-03-01', 50), (${ser.id}, '2024-06-02', 80), (${ser.id}, '2024-09-01', 85)`;
      const jump = await request("/api/goals", { method: "POST", body: JSON.stringify({ title: "Jump 80", targetValue: 80, startsOn: "2024-01-01", direction: "increase", sourceType: "metric_series", sourceId: ser.id, aggregation: "latest" }) });
      assert.equal(jump.response.status, 201);
      assert.equal(Number(await count("Goals reached", "?period=year&date=2024-06-01")), goalsBefore + 1);
      assert.equal(await count("Goals reached", "?period=month&date=2024-06-10"), "1");
      assert.equal(await count("Goals reached", "?period=month&date=2024-09-10"), undefined);
      const [ran] = await sql`insert into challenges (user_id, name, duration_days, strict_mode) values (${userId}, 'Ran its course', 10, false) returning id`;
      await sql`insert into challenge_attempts (challenge_id, attempt_no, started_on) values (${ran.id}, 1, '2024-06-01')`;
      assert.equal(await count("Challenges finished", "?period=month&date=2024-06-10"), "1");
      assert.equal(await count("Challenges finished", "?period=month&date=2024-07-10"), undefined);
      const allMedia = Number(await count("Watched, read or played", "?period=all") ?? 0);
      const [seen] = await sql`insert into media_items (user_id, kind, title, status) values (${userId}, 'anime', 'No date', 'completed') returning id`;
      assert.equal(Number(await count("Watched, read or played", "?period=all")), allMedia + 1);
      const [ex] = await sql`select id from exercises where user_id is null limit 1`;
      for (const kind of ["1rm", "max_weight"]) await sql`insert into personal_records (user_id, exercise_id, kind, value, achieved_at) values (${userId}, ${ex.id}, ${kind}, 60, '2024-06-05T06:00:00Z')`;
      assert.equal(await count("Personal bests", "?period=month&date=2024-06-10"), "1", "one exercise on one day is one best");
      await sql`delete from personal_records where user_id = ${userId} and achieved_at = '2024-06-05T06:00:00Z'`;
      await sql`delete from media_items where id = ${seen.id}`; await sql`delete from challenges where id = ${ran.id}`;
      await sql`delete from goals where id = ${jump.body?.id as string}`; await sql`delete from metric_series where id = ${ser.id}`;
      await sql`alter table meditation_sessions rename to meditation_sessions_broken`;
      const brokenOv = await ov("?period=month&date=2026-11-15");
      assert.equal(brokenOv.status, 200, "The summary survives one failing section");
      const brokenText = await brokenOv.text();
      assert.match(brokenText, /What you(&#x27;|&apos;|')ve done(<!-- -->)? couldn(&#x27;|&apos;|')t load/);
      assert.match(brokenText, /Mood and energy/);
      await sql`alter table meditation_sessions_broken rename to meditation_sessions`;

      // Bills and investments.
      const bill = (b: object) => request("/api/finance/bills", { method: "POST", body: JSON.stringify({ accountId: acct.id, name: "Rent", amountMinor: 1500000, cadence: "monthly", dayOfMonth: 1, ...b }) });
      const b1 = await bill({});
      assert.equal(b1.response.status, 201);
      assert.equal((await bill({ cadence: "yearly" })).response.status, 400, "yearly needs a month");
      assert.equal((await bill({ accountId: foreign.id })).response.status, 404, "someone else's account");
      assert.equal((await bill({ amountMinor: 0 })).response.status, 400);
      await assert.rejects(sql`insert into recurring_bills (user_id, account_id, name, amount_minor, cadence, day_of_month, month_of_year) values (${userId}, ${acct.id}, 'x', 5, 'monthly', 1, 3)`, "cadence CHECK");
      const payDue = "2026-12-01";
      const pay = (id: string, dueOn: string) => request(`/api/finance/bills/${id}/pay`, { method: "POST", body: JSON.stringify({ dueOn }) });
      assert.equal((await pay(b1.body?.id as string, "2026-12-02")).response.status, 400, "not a due date");
      assert.equal((await pay(b1.body?.id as string, payDue)).response.status, 201);
      assert.equal((await pay(b1.body?.id as string, payDue)).response.status, 409, "paying a cycle twice");
      const [{ billTx }] = await sql`select count(*)::int as "billTx" from transactions where payee = 'Rent' and source = 'recurring' and amount_minor = -1500000`;
      assert.equal(billTx, 1, "exactly one transaction recorded");
      const [theirBill] = await sql`insert into recurring_bills (user_id, account_id, name, amount_minor, cadence, day_of_month) values (${other.id}, ${foreign.id}, 'Theirs', 5, 'monthly', 1) returning id`;
      assert.equal((await pay(theirBill.id, payDue)).response.status, 404);
      for (const [body, status] of [[{ amountMinor: 1600000 }, 200], [{ amountMinor: -1 }, 400], [{}, 400]] as const) assert.equal((await request(`/api/finance/bills/${b1.body?.id}`, { method: "PATCH", body: JSON.stringify(body) })).response.status, status);
      const [{ changed }] = await sql`select amount_minor as changed from recurring_bills where id = ${b1.body?.id as string}`;
      assert.equal(changed, 1600000, "changing the amount keeps the rest");
      await request(`/api/finance/bills/${b1.body?.id}`, { method: "PATCH", body: JSON.stringify({ amountMinor: 1500000 }) });
      assert.equal((await request(`/api/finance/bills/${b1.body?.id}`, { method: "PATCH", body: JSON.stringify({ active: false }) })).response.status, 200);
      const inv = await request("/api/finance/investments", { method: "POST", body: JSON.stringify({ name: "Index SIP", kind: "sip" }) });
      assert.equal(inv.response.status, 201);
      assert.equal((await request("/api/finance/investments", { method: "POST", body: JSON.stringify({ name: "index sip", kind: "sip" }) })).response.status, 409);
      const entry = (b: object) => request(`/api/finance/investments/${inv.body?.id}/entries`, { method: "POST", body: JSON.stringify({ date: "2026-12-01", ...b }) });
      assert.equal((await entry({ kind: "contribution", amountMinor: 500000 })).response.status, 201);
      assert.equal((await entry({ kind: "valuation", amountMinor: 520000 })).response.status, 201);
      assert.equal((await entry({ kind: "contribution", amountMinor: 0 })).response.status, 400);
      assert.equal((await entry({ kind: "valuation", amountMinor: -1 })).response.status, 400);
      await assert.rejects(sql`insert into investment_entries (investment_id, date, kind, amount_minor) values (${inv.body?.id as string}, '2026-12-01', 'valuation', -5)`, "entry CHECK");
      const [theirInv] = await sql`insert into investments (user_id, name, kind) values (${other.id}, 'Theirs', 'sip') returning id`;
      assert.equal((await request(`/api/finance/investments/${theirInv.id}/entries`, { method: "POST", body: JSON.stringify({ date: "2026-12-01", kind: "contribution", amountMinor: 5 }) })).response.status, 404);
      assert.match(await (await fetch(`${baseUrl}/finance/investments`, { headers: { cookie } })).text(), /Index SIP/);
      assert.equal((await fetch(`${baseUrl}/finance/bills`, { headers: { cookie } })).status, 200);

      // Practice log keeps the "Problems solved" measure in step.
      const prob = (b: object) => request("/api/practice", { method: "POST", body: JSON.stringify({ date: "2026-12-04", title: "Two Sum", topic: "arrays", difficulty: "easy", ...b }) });
      const pr1 = await prob({});
      assert.equal(pr1.response.status, 201);
      const pr2 = await prob({ title: "3Sum", url: "https://leetcode.com/problems/3sum" });
      assert.equal(pr2.response.status, 201);
      assert.equal((await prob({ title: "Evil", url: "javascript:alert(1)" })).response.status, 400, "only http(s) links");
      assert.equal((await prob({ difficulty: "impossible" })).response.status, 400);
      const solvedAt = async () => (await sql`select p.value::float as v from metric_points p join metric_series s on s.id = p.series_id where s.user_id = ${userId} and s.key = 'problems_solved' and p.date = '2026-12-04'`)[0]?.v;
      assert.equal(await solvedAt(), 2, "measure equals the day's count");
      assert.equal((await request(`/api/practice/${pr2.body?.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal(await solvedAt(), 1);
      assert.equal((await request(`/api/practice/${pr1.body?.id}`, { method: "DELETE" })).response.status, 200);
      assert.equal(await solvedAt(), undefined, "no point when nothing was solved");
      assert.equal((await request(`/api/practice/${pr1.body?.id}`, { method: "DELETE" })).response.status, 404);
      assert.equal((await fetch(`${baseUrl}/practice`, { headers: { cookie } })).status, 200);

      // Goals: several habits into one total, and the lifecycle.
      const habit2 = await request("/api/habits", { method: "POST", body: JSON.stringify({ name: "Second habit", schedule: { kind: "daily" }, targetValue: 1, difficulty: "easy" }) });
      assert.equal(habit2.response.status, 201);
      const mkGoal = (b: object) => request("/api/goals", { method: "POST", body: JSON.stringify({ title: "Combined", targetValue: 10, startsOn: "2026-11-01", direction: "increase", sourceType: "habit", sourceId: habit.body?.id, aggregation: "count", extraSourceIds: [], ...b }) });
      const multi = await mkGoal({ extraSourceIds: [habit2.body?.id] });
      assert.equal(multi.response.status, 201);
      const [{ nLinks }] = await sql`select count(*)::int as "nLinks" from goal_links where goal_id = ${multi.body?.id as string}`;
      assert.equal(nLinks, 2);
      assert.equal((await mkGoal({ extraSourceIds: [habit.body?.id] })).response.status, 400, "a habit can't be added twice");
      assert.equal((await mkGoal({ extraSourceIds: [ghost] })).response.status, 404, "unknown extra source");
      assert.equal((await mkGoal({ sourceType: "metric_series", sourceId: sid, aggregation: "latest", extraSourceIds: [habit2.body?.id] })).response.status, 400, "only habits combine");
      await sql`insert into habit_logs (habit_id, date) values (${habit2.body?.id as string}, '2026-11-10'), (${habit2.body?.id as string}, '2026-11-11')`;
      const multiGoalsHtml = await (await fetch(`${baseUrl}/goals`, { headers: { cookie } })).text();
      assert.match(multiGoalsHtml, /Second habit/, "breakdown names each source");
      // Look-back must total ALL of a multi-habit goal's habits, not just one of them.
      await sql`insert into habit_logs (habit_id, date) values (${habit.body?.id as string}, '2026-11-12')`;
      await sql`update goals set cadence = 'monthly', cadence_target = 2 where id = ${multi.body?.id as string}`;
      const lookbackHtml = await (await fetch(`${baseUrl}/goals/review?month=2026-11`, { headers: { cookie } })).text();
      const [{ both, nFirst, nSecond }] = await sql`
        select count(*)::int as both,
               count(*) filter (where habit_id = ${habit.body?.id as string})::int as "nFirst",
               count(*) filter (where habit_id = ${habit2.body?.id as string})::int as "nSecond"
        from habit_logs where habit_id in (${habit.body?.id as string}, ${habit2.body?.id as string}) and date between '2026-11-01' and '2026-11-30'`;
      assert.ok(nFirst > 0 && nSecond > 0 && both === nFirst + nSecond, "both habits have November logs");
      assert.match(lookbackHtml.replace(/<[^>]+>/g, ""), new RegExp(`Monthly target 2\\s*:?\\s*reached\\s*${both}\\b`), `look-back totals both habits (${nFirst} + ${nSecond})`);
      const goalId = multi.body?.id as string;
      assert.equal((await request(`/api/goals/${goalId}`, { method: "PATCH", body: JSON.stringify({ status: "paused" }) })).response.status, 200);
      const [{ gs }] = await sql`select status as gs from goals where id = ${goalId}`;
      assert.equal(gs, "paused");
      assert.equal((await request(`/api/goals/${goalId}`, { method: "PATCH", body: JSON.stringify({ status: "nope" }) })).response.status, 400);
      assert.equal((await request(`/api/goals/${ghost}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) })).response.status, 404);
      assert.equal((await request(`/api/goals/${goalId}`, { method: "DELETE" })).response.status, 200);
      assert.equal((await request(`/api/goals/${goalId}`, { method: "DELETE" })).response.status, 404);
      const [{ leftLinks }] = await sql`select count(*)::int as "leftLinks" from goal_links where goal_id = ${goalId}`;
      assert.equal(leftLinks, 0, "deleting a goal removes its links");
      assert.equal((await sql`select count(*)::int as n from habit_logs where habit_id = ${habit2.body?.id as string}`)[0].n, 2, "the measured records are untouched");

      const logout = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { cookie },
        redirect: "manual",
      });
      assert.equal(logout.status, 303);
      assert.match(logout.headers.get("clear-site-data") ?? "", /"storage"/);

      const accountIds = [randomUUID(), randomUUID()];
      for (const [index, id] of accountIds.entries()) {
        const account = await request("/api/finance/accounts", {
          method: "POST",
          body: JSON.stringify({
            id,
            name: `Audit account ${index + 1}`,
            type: "checking",
            openingBalanceMinor: 0,
          }),
        });
        assert.equal(account.response.status, 201);
        assert.equal(account.body?.id, id);
      }

      const transfer = await request("/api/finance/transactions", {
        method: "POST",
        body: JSON.stringify({
          id: randomUUID(),
          toId: randomUUID(),
          kind: "transfer",
          date: "2026-09-30",
          amountMinor: 12_345,
          fromAccountId: accountIds[0],
          toAccountId: accountIds[1],
        }),
      });
      assert.equal(transfer.response.status, 201);
      assertUuid(transfer.body?.transferGroupId);
      const transferRows = await sql`
        select amount_minor from transactions
        where transfer_group_id = ${transfer.body?.transferGroupId as string}
      `;
      assert.equal(transferRows.length, 2);
      assert.equal(transferRows.reduce((sum, row) => sum + row.amount_minor, 0), 0);

      const taskId = randomUUID();
      const task = await request("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          id: taskId,
          title: "Audit recurrence",
          scheduledFor: "2026-09-30",
          priority: "none",
          recurrenceRule: "FREQ=WEEKLY",
        }),
      });
      assert.equal(task.response.status, 201);

      const [firstCompletion, secondCompletion] = await Promise.all([
        request(`/api/tasks/${taskId}/complete`, { method: "POST" }),
        request(`/api/tasks/${taskId}/complete`, { method: "POST" }),
      ]);
      assert.equal(firstCompletion.response.status, 200);
      assert.equal(secondCompletion.response.status, 200);
      const successors = await sql`
        select id from tasks where parent_task_id = ${taskId}
      `;
      assert.equal(successors.length, 1);

      const challengeId = randomUUID();
      const challenge = await request("/api/challenges", {
        method: "POST",
        body: JSON.stringify({
          id: challengeId,
          name: "One-day audit challenge",
          durationDays: 1,
          strictMode: true,
          rules: [{ label: "Complete the audit", kind: "bool", targetValue: null, unit: null }],
        }),
      });
      assert.equal(challenge.response.status, 201);
      const [challengeRule] = await sql<{ id: string }[]>`
        select id from challenge_rules where challenge_id = ${challengeId}
      `;
      const [challengeAttempt] = await sql<{ startedOn: string | Date }[]>`
        select started_on as "startedOn" from challenge_attempts where challenge_id = ${challengeId}
      `;
      assert.ok(challengeRule?.id);
      assert.ok(challengeAttempt?.startedOn);
      const challengeDate = typeof challengeAttempt.startedOn === "string"
        ? challengeAttempt.startedOn
        : challengeAttempt.startedOn.toISOString().slice(0, 10);
      const challengeCheckIn = await request(`/api/challenges/${challengeId}/today`, {
        method: "POST",
        body: JSON.stringify({
          date: challengeDate,
          logs: [{ ruleId: challengeRule.id, done: true }],
        }),
      });
      assert.equal(challengeCheckIn.response.status, 200);
      assert.equal(challengeCheckIn.body?.passed, true);
      const [challengeState] = await sql<{ status: string; outcome: string }[]>`
        select c.status, a.outcome
        from challenges c
        join challenge_attempts a on a.challenge_id = c.id
        where c.id = ${challengeId}
      `;
      assert.equal(challengeState?.status, "completed");
      assert.equal(challengeState?.outcome, "completed");

      const studySessionId = randomUUID();
      const studySession = await request("/api/study/sessions", {
        method: "POST",
        body: JSON.stringify({
          id: studySessionId,
          intention: "Audit timer concurrency",
          plan: {
            phases: [{ index: 0, kind: "focus", cycle: 1, plannedSeconds: 3_600, isLongBreak: false }],
            plannedFocusSeconds: 3_600,
            plannedBreakSeconds: 0,
          },
        }),
      });
      assert.equal(studySession.response.status, 201);
      const [firstPause, secondPause] = await Promise.all([
        request(`/api/study/sessions/${studySessionId}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "pause" }),
        }),
        request(`/api/study/sessions/${studySessionId}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "pause" }),
        }),
      ]);
      assert.deepEqual(
        [firstPause.response.status, secondPause.response.status].sort(),
        [200, 409],
      );
      const [studyState] = await sql<{ status: string; pauseCount: number }[]>`
        select status, pause_count as "pauseCount" from study_sessions where id = ${studySessionId}
      `;
      assert.equal(studyState?.status, "paused");
      assert.equal(studyState?.pauseCount, 1);
      // A running session is on the shared date axis...
      const [onCalendar] = await sql<{ n: number }[]>`
        select count(*)::int as n from calendar_items
        where source = 'study_session' and source_id = ${studySessionId}
      `;
      assert.equal(onCalendar?.n, 1);
      const endStudy = await request(`/api/study/sessions/${studySessionId}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "finish", early: true }),
      });
      assert.equal(endStudy.response.status, 200);
      // ...but abandoning it with no focus time removes the noise.
      const [afterCancel] = await sql<{ n: number }[]>`
        select count(*)::int as n from calendar_items
        where source = 'study_session' and source_id = ${studySessionId}
      `;
      assert.equal(afterCancel?.n, 0);

      const setup = await request("/api/auth/2fa/setup", { method: "POST" });
      assert.equal(setup.response.status, 200);
      assert.equal(typeof setup.body?.secret, "string");
      const secret = setup.body?.secret as string;
      const verifySetup = await request("/api/auth/2fa/verify", {
        method: "POST",
        body: JSON.stringify({ code: totpCode(secret) }),
      });
      assert.equal(verifySetup.response.status, 200);
      assert.ok(Array.isArray(verifySetup.body?.recoveryCodes));
      const recoveryCode = verifySetup.body?.recoveryCodes?.[0];
      assert.equal(typeof recoveryCode, "string");

      const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "audit@example.test", password }),
      });
      assert.equal(loginResponse.status, 200);
      const loginBody = await loginResponse.json() as { requiresTwoFactor?: boolean };
      assert.equal(loginBody.requiresTwoFactor, true);
      const pendingMatch = loginResponse.headers
        .get("set-cookie")
        ?.match(/(lt_2fa_pending=[^;]+)/);
      assert.ok(pendingMatch?.[1]);

      const recoveryLogin = await fetch(`${baseUrl}/api/auth/verify-2fa`, {
        method: "POST",
        headers: {
          cookie: pendingMatch[1],
          "content-type": "application/json",
        },
        body: JSON.stringify({ code: recoveryCode }),
      });
      assert.equal(recoveryLogin.status, 200);
      const [{ usedRecoveryCodes }] = await sql`
        select count(*)::int as "usedRecoveryCodes"
        from two_factor_recovery_codes
        where user_id = ${userId} and used_at is not null
      `;
      assert.equal(usedRecoveryCodes, 1);

      // Section isolation: break one section's table (the database is a throwaway
      // copy) and require Today to still render everything else.
      const todayOk = await fetch(`${baseUrl}/`, { headers: { cookie } });
      assert.equal(todayOk.status, 200);
      assert.doesNotMatch(await todayOk.text(), /couldn(&#x27;|&apos;|')t load/);
      await sql`alter table nutrition_targets rename to nutrition_targets_broken`;
      const todayBroken = await fetch(`${baseUrl}/`, { headers: { cookie } });
      assert.equal(todayBroken.status, 200, "Today must survive one failing section");
      const brokenHtml = await todayBroken.text();
      assert.match(brokenHtml, /Couldn(&#x27;|&apos;|')t load(<!-- -->)?<\/span><span[^>]*>Eaten today/);
      assert.doesNotMatch(brokenHtml, /Habits(<!-- -->)? couldn(&#x27;|&apos;|')t load/);
      assert.match(brokenHtml, /aria-label="The last seven days"/, "the rest of Home is still there");
      await sql`alter table nutrition_targets_broken rename to nutrition_targets`;

      for (const q of ["", "?month=2026-11", "?month=garbage"]) {
        const review = await fetch(`${baseUrl}/goals/review${q}`, { headers: { cookie } });
        assert.equal(review.status, 200, `goals look-back ${q}`);
      }

      // Diagnostics: the failed Today section must have been logged locally.
      let logged = 0;
      for (let i = 0; i < 20 && logged === 0; i++) {
        [{ logged }] = await sql`select count(*)::int as logged from app_log where area = 'food'`;
        if (logged === 0) await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(logged > 0, "settle() failure should be written to app_log");
      const anon = await fetch(`${baseUrl}/api/diagnostics`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ area: "x", message: "y" }),
      });
      assert.equal(anon.status, 401);
      const bad = await fetch(`${baseUrl}/api/diagnostics`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ area: "", message: "y" }),
      });
      assert.equal(bad.status, 400);
      const good = await fetch(`${baseUrl}/api/diagnostics`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ area: "page", message: "x".repeat(500) }),
      });
      assert.equal(good.status, 200);
      const diagPage = await fetch(`${baseUrl}/settings/about`, { headers: { cookie } });
      assert.equal(diagPage.status, 200);
      const logExport = JSON.stringify(
        await (await fetch(`${baseUrl}/api/export?format=json&includeJournals=true`, { headers: { cookie } })).json(),
      );
      assert.ok(!logExport.includes("app_log") && !logExport.includes("appLog"), "log must not be exported");
      assert.equal((await fetch(`${baseUrl}/api/diagnostics`, { method: "DELETE", headers: { cookie } })).status, 200);
      const [{ left }] = await sql`select count(*)::int as left from app_log`;
      assert.equal(left, 0);

      // ---- Older modules, end to end: each section checks the write AND the database. ----
      const post = (path: string, body: unknown, method = "POST") =>
        request(path, { method, body: JSON.stringify(body) });
      const stranger = other.id as string;

      // Fitness: session lifecycle, idempotent sets, finish once, ownership.
      {
        const [ex] = await sql`insert into exercises (name, kind) values ('Audit squat', 'strength') returning id`;
        const wid = randomUUID();
        assert.equal((await post("/api/fitness/workouts", { id: wid, date: "2026-12-01", name: "Audit" })).response.status, 201);
        const replay = await post("/api/fitness/workouts", { id: wid, date: "2026-12-01" });
        assert.equal(replay.response.status, 200);
        assert.equal(replay.body?.replayed, true);
        assert.equal((await post("/api/fitness/workouts", { date: "01-12-2026" })).response.status, 400);
        assert.equal((await post("/api/fitness/workouts", { routineId: randomUUID() })).response.status, 404);
        const [{ n: workoutRows }] = await sql`select count(*)::int as n from workouts where id = ${wid}`;
        assert.equal(workoutRows, 1, "replayed create must not duplicate");

        assert.equal((await post(`/api/fitness/workouts/${wid}/exercises`, { exerciseId: randomUUID() })).response.status, 404);
        assert.equal((await post(`/api/fitness/workouts/${wid}/exercises`, { exerciseId: ex.id, sets: 2 })).response.status, 201);
        const [entry] = await sql`select id from workout_exercises where workout_id = ${wid}`;
        const set = { workoutExerciseId: entry.id, setIndex: 0, reps: 5, weightKg: 60, completed: true };
        assert.equal((await post(`/api/fitness/workouts/${wid}/sets`, set)).response.status, 200);
        assert.equal((await post(`/api/fitness/workouts/${wid}/sets`, { ...set, reps: 6 })).response.status, 200);
        const [{ n: setRows, reps: savedReps }] = await sql`
          select count(*)::int as n, max(reps)::int as reps from workout_sets where workout_exercise_id = ${entry.id} and set_index = 0`;
        assert.equal(setRows, 1, "a re-sent set updates in place");
        assert.equal(savedReps, 6);
        assert.equal((await post(`/api/fitness/workouts/${wid}/sets`, { ...set, reps: -1 })).response.status, 400);
        assert.equal((await post(`/api/fitness/workouts/${wid}/sets`, { ...set, weightKg: 5000 })).response.status, 400);
        assert.equal((await post(`/api/fitness/workouts/${wid}/sets`, { ...set, workoutExerciseId: randomUUID() })).response.status, 404);

        const fin = await post(`/api/fitness/workouts/${wid}`, { finish: true }, "PATCH");
        assert.equal(fin.response.status, 200);
        assert.equal((await post(`/api/fitness/workouts/${wid}`, { finish: true }, "PATCH")).response.status, 200);
        const [{ n: xpRows }] = await sql`select count(*)::int as n from xp_events where source_id = ${wid} and reason = 'workout_logged'`;
        assert.equal(xpRows, 1, "finishing twice awards XP once");
        assert.equal((await request(`/api/fitness/workouts/${wid}`)).response.status, 200);

        // A finished workout can be deleted: its records go, a best it was hiding takes their place, and the XP stays.
        {
          const bests = async () => (await sql`select value::float as value from personal_records where user_id = ${userId} and exercise_id = ${ex.id} and kind = 'max_weight' order by value`).map((r) => r.value);
          const lift = async (date: string, weightKg: number, finish = true) => {
            const id = randomUUID();
            await post("/api/fitness/workouts", { id, date, name: "Audit lift" });
            await post(`/api/fitness/workouts/${id}/exercises`, { exerciseId: ex.id, sets: 1 });
            const [row] = await sql`select id from workout_exercises where workout_id = ${id}`;
            assert.equal((await post(`/api/fitness/workouts/${id}/sets`, { workoutExerciseId: row.id, setIndex: 0, reps: 5, weightKg, completed: true })).response.status, 200);
            if (finish) assert.equal((await post(`/api/fitness/workouts/${id}`, { finish: true }, "PATCH")).response.status, 200);
            return id;
          };
          const remove = (id: string) => request(`/api/fitness/workouts/${id}`, { method: "DELETE" });
          const typo = await lift("2026-12-02", 200), hidden = await lift("2026-12-03", 80);
          assert.deepEqual(await bests(), [60, 200]);
          assert.equal((await remove(typo)).response.status, 200);
          assert.deepEqual(await bests(), [60, 80]);
          const [{ n: kept }] = await sql`select count(*)::int as n from xp_events where source_id = ${typo}`;
          assert.equal(kept, 1, "XP earned stays earned");
          assert.equal((await remove(typo)).response.status, 200, "deleting twice is fine");
          assert.equal((await remove(hidden)).response.status, 200);
          assert.deepEqual(await bests(), [60]);
          const live = await lift("2026-12-04", 50, false);
          assert.equal((await remove(live)).response.status, 409, "one still running, with sets in it, is not thrown away");
          await sql`delete from workouts where id = ${live}`;
        }

        const [theirs] = await sql`insert into workouts (user_id, date) values (${stranger}, '2026-12-01') returning id`;
        assert.equal((await request(`/api/fitness/workouts/${theirs.id}`)).response.status, 404);
        assert.equal((await post(`/api/fitness/workouts/${theirs.id}`, { name: "x" }, "PATCH")).response.status, 404);
        await request(`/api/fitness/workouts/${theirs.id}`, { method: "DELETE" });
        assert.equal((await sql`select id from workouts where id = ${theirs.id}`).length, 1, "never someone else's");
        assert.equal((await request("/api/fitness/workouts/not-a-uuid")).response.status, 404);

        // Routines and the weekly plan.
        const routine = await post("/api/fitness/routines", { name: "Audit push", progressionPolicy: "linear" });
        assert.ok([200, 201].includes(routine.response.status), `routine create ${routine.response.status}`);
        const routineId = routine.body?.id as string;
        assertUuid(routineId);
        assert.equal((await post("/api/fitness/routines", { name: "" })).response.status, 400);
        const moves = "Bench press 3x8 60kg\nPlank 3x45s";
        assert.equal((await post(`/api/fitness/routines/${routineId}`, { name: "Audit push", notes: moves }, "PATCH")).response.status, 200);
        const [{ notes: keptMoves }] = await sql`select notes from routines where id = ${routineId}`;
        assert.equal(keptMoves, moves, "a routine keeps its sets and reps");
        const [theirRoutine] = await sql`insert into routines (user_id, name, notes) values (${stranger}, 'Theirs', 'Squat 5x5') returning id`;
        assert.equal((await request(`/fitness/routines/${theirRoutine.id}/edit`)).response.status, 404);
        assert.equal((await post("/api/fitness/plan", { weekday: 1, routineId }, "PUT")).response.status, 200);
        assert.equal((await post("/api/fitness/plan", { weekday: 9, routineId }, "PUT")).response.status, 400);
        assert.equal((await post("/api/fitness/plan", { weekday: 1, routineId: randomUUID() }, "PUT")).response.status, 404);
        assert.equal((await post("/api/fitness/plan", { date: "2026-12-07", routineId: null }, "PUT")).response.status, 200);
        const [{ n: restDay }] = await sql`select count(*)::int as n from plan_overrides where user_id = ${userId} and routine_id is null`;
        assert.equal(restDay, 1, "an explicit rest day is a row");
        for (const page of ["/fitness", "/fitness/plan", "/fitness/routines/new", `/fitness/routines/${routineId}/edit`, `/fitness/new?routine=${routineId}`, "/fitness/exercises", "/fitness/body", "/fitness/new", `/fitness/${wid}`]) {
          assert.equal((await request(page)).response.status, 200, page);
        }
        assert.equal((await request("/api/fitness/exercises?search=squat")).response.status, 200);
        // Exercises an older version kept in rows still show, with everything set on them, until the text that includes them is saved.
        {
          const old = randomUUID(), [bench] = await sql`insert into exercises (user_id, name) values (${userId}, 'Audit bench') returning id`;
          await sql`insert into routines (id, user_id, name, notes) values (${old}, ${userId}, 'Audit old', 'Warm up first')`;
          await sql`insert into routine_exercises (routine_id, exercise_id, sort, target_sets, target_reps, target_weight_kg, rest_seconds, superset_group) values (${old}, ${bench.id}, 0, 3, 8, 60, 90, 0)`;
          const page = await (await fetch(`${baseUrl}/fitness/routines/${old}/edit`, { headers: { cookie } })).text();
          for (const words of ["Warm up first", "Audit bench (superset 1, rest 90 s)"]) assert.ok(page.includes(words), `the old routine still shows ${words}`);
          assert.equal((await post(`/api/fitness/routines/${old}`, { notes: "Warm up first" }, "PATCH")).response.status, 200);
          assert.ok(!(await (await fetch(`${baseUrl}/fitness/routines/${old}/edit`, { headers: { cookie } })).text()).includes("Audit bench"), "a line you removed stays removed");
          await sql`delete from routines where id = ${old}`;
          await sql`delete from exercises where id = ${bench.id}`;
        }
        // The exercise list comes with Atlas, search takes any words in any order, and a workout written as text shows what it worked.
        {
          const [{ n }] = await sql`select count(*)::int as n from exercises where user_id is null`;
          assert.ok(n > 1300, `a new Atlas has its exercise list, not ${n}`);
          const found = (await request("/api/fitness/exercises?search=db%20curls")).body as unknown as { name: string }[];
          assert.ok(found.length && found.every((f) => /dumbbell/i.test(f.name) && /curl/i.test(f.name)), "db curls finds dumbbell curls");
          assert.deepEqual((await post("/api/fitness/muscles", { text: "Bench press 3x8 60kg\nFelt good" })).body, { muscles: ["Chest", "Shoulders", "Triceps"] });
          assert.equal((await post("/api/fitness/muscles", { text: 5 })).response.status, 400);
          const typed = randomUUID(), page = async (path: string) => (await fetch(`${baseUrl}${path}`, { headers: { cookie } })).text();
          assert.ok((await post("/api/fitness/log", { id: typed, date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()), name: "Audit typed", notes: "Calf raises 4x15", effort: null, tags: "", routineId: null, saveRoutine: false }, "PUT")).response.ok);
          for (const path of [`/fitness/${typed}`, "/fitness"]) assert.match(await page(path), /Calves/, `${path} says what it worked`);
          assert.doesNotMatch(await page("/fitness/body"), /nothing to map yet/);
          await sql`delete from workouts where id = ${typed}`;
        }
        // A second try after a lost reply keeps the newer wording; removing a routine takes it out of the week.
        const retried = randomUUID();
        assert.equal((await post("/api/fitness/routines", { id: retried, name: "Audit legs", notes: "Squat 3x5" })).response.status, 201);
        assert.equal((await post("/api/fitness/routines", { id: retried, name: "Audit legs", notes: "Squat 5x5" })).response.status, 200);
        assert.equal((await post("/api/fitness/routines", { id: theirRoutine.id, name: "Mine now", notes: "x" })).response.status, 409);
        assert.equal((await post("/api/fitness/plan", { weekday: 2, routineId: retried }, "PUT")).response.status, 200);
        const kept = async () => (await sql`select r.notes, r.archived, (select count(*)::int from routine_schedule s where s.routine_id = r.id) as days from routines r where r.id = ${retried}`)[0];
        assert.deepEqual({ ...(await kept()) }, { notes: "Squat 5x5", archived: false, days: 1 });
        assert.equal((await request(`/api/fitness/routines/${retried}`, { method: "DELETE" })).response.status, 200);
        assert.deepEqual({ ...(await kept()) }, { notes: "Squat 5x5", archived: true, days: 0 });
        assert.equal((await sql`select name from routines where id = ${theirRoutine.id}`)[0].name, "Theirs");
        for (const [from, to] of [["/fitness/routines", "/fitness"], ["/food/recipes", "/food"]]) assert.equal(new URL((await fetch(`${baseUrl}${from}`, { headers: { cookie } })).url).pathname, to);
      }

      // Food: foods, entries, targets, daily totals.
      {
        const food = await post("/api/food/foods", { name: "Audit rice", kcal: 200, proteinG: 10, servingSize: 100, servingUnit: "g" });
        assert.equal(food.response.status, 201);
        const foodId = food.body?.id as string;
        assert.equal((await post("/api/food/foods", { name: "", kcal: 1 })).response.status, 400);
        assert.equal((await post("/api/food/foods", { name: "Bad", kcal: -1 })).response.status, 400);
        const entryId = randomUUID();
        const logged = await post("/api/food/entries", { id: entryId, foodId, date: "2026-12-01", amount: 150 });
        assert.equal(logged.response.status, 200);
        await post("/api/food/entries", { id: entryId, foodId, date: "2026-12-01", amount: 150 });
        const [{ n: entryRows }] = await sql`select count(*)::int as n from food_entries where id = ${entryId}`;
        assert.equal(entryRows, 1, "replayed entry lands on one row");
        assert.match(JSON.stringify(logged.body), /300/, "150 g of a 200 kcal/100 g food is 300 kcal");
        assert.equal((await post("/api/food/entries", { foodId: randomUUID(), date: "2026-12-01", amount: 1 })).response.status, 404);
        assert.equal((await post("/api/food/entries", { foodId, date: "2026-12-01", amount: 0 })).response.status, 400);
        assert.equal((await request("/api/food/day?date=2026-12-01")).response.status, 200);
        assert.equal((await post("/api/food/targets", { kcal: 2000, proteinG: 120 }, "PUT")).response.status, 200);
        assert.equal((await post("/api/food/targets", { kcal: -5 }, "PUT")).response.status, 400);
        assert.equal((await request(`/api/food/entries/${entryId}`, { method: "DELETE" })).response.status, 200);
        const [{ n: gone }] = await sql`select count(*)::int as n from food_entries where id = ${entryId}`;
        assert.equal(gone, 0);
        const [theirFood] = await sql`insert into foods (user_id, name, kcal, serving_size, serving_unit) values (${stranger}, 'Theirs', 1, 100, 'g') returning id`;
        assert.equal((await post("/api/food/entries", { foodId: theirFood.id, date: "2026-12-01", amount: 1 })).response.status, 404);
        for (const page of ["/food", "/food/log", "/food/recipes/new", "/food/foods", "/food/targets", "/food/new", `/food/foods/${foodId}`]) assert.equal((await request(page)).response.status, 200, page);
      }

      // Decisions became notes: an old address still opens the note.
      {
        const did = randomUUID();
        assert.equal(new URL((await fetch(`${baseUrl}/decisions/${did}`, { headers: { cookie } })).url).pathname, `/notes/${did}`, "an old decision opens the note it became");
      }

      // Study presets, settings, today's habits.
      {
        const flow = { name: "Audit flow", focusSeconds: null, shortBreakSeconds: null, longBreakSeconds: null, cyclesBeforeLongBreak: null, plannedFocusBlocks: null };
        assert.equal((await post("/api/study/presets", flow)).response.status, 201);
        assert.equal((await post("/api/study/presets", { ...flow, focusSeconds: 1500 })).response.status, 400);
        assert.equal((await post("/api/study/presets", { ...flow, name: "" })).response.status, 400);
        assert.equal((await request("/api/habits/today")).response.status, 200);
        for (const page of ["/study", "/study/new", "/study/presets/new", "/settings"]) assert.equal((await request(page)).response.status, 200, page);
        const prefs = { name: "Audit", timezone: "Asia/Kolkata", currency: "inr", theme: "dark", weekStartsOn: 1 };
        assert.equal((await post("/api/settings", prefs, "PATCH")).response.status, 200);
        const [saved] = await sql`select currency, timezone from users where id = ${userId}`;
        assert.equal(saved.currency, "INR");
        assert.equal(saved.timezone, "Asia/Kolkata");
        assert.equal((await post("/api/settings", { ...prefs, timezone: "Mars/Base" }, "PATCH")).response.status, 400);
        assert.equal((await post("/api/settings", { ...prefs, currency: "RUPEES" }, "PATCH")).response.status, 400);
        assert.equal((await post("/api/settings", { ...prefs, weekStartsOn: 9 }, "PATCH")).response.status, 400);
        // Yen has no smaller coin, so switching to it would make every saved amount a hundred times bigger.
        const yen = await post("/api/settings", { ...prefs, currency: "JPY" }, "PATCH");
        assert.equal(yen.response.status, 409);
        assert.match(yen.body?.error as string, /amounts would come out wrong/);
      }

      // Finance edits: account/category/transaction mutation and the transfer invariant.
      {
        const [from, to] = accountIds;
        assert.equal((await post(`/api/finance/accounts/${from}`, { name: "Renamed", type: "checking", openingBalanceMinor: 0 }, "PATCH")).response.status, 200);
        assert.equal((await post(`/api/finance/accounts/${foreign.id}`, { name: "Mine now", type: "checking" }, "PATCH")).response.status, 404);
        assert.equal((await post("/api/finance/accounts/not-a-uuid", { name: "x" }, "PATCH")).response.status, 404);
        const cat = await post("/api/finance/categories", { name: "Audit cat", kind: "expense" });
        assert.equal(cat.response.status, 201);
        assert.equal((await post("/api/finance/categories", { name: "Orphan", kind: "expense", parentId: randomUUID() })).response.status, 404);
        assert.equal((await post("/api/finance/categories", { name: "", kind: "expense" })).response.status, 400);

        const legs = await sql`select id, amount_minor from transactions where account_id in (${from}, ${to}) and date = '2026-09-30' order by amount_minor`;
        assert.equal(legs.length, 2, "a transfer is a pair of rows");
        assert.equal(Number(legs[0].amount_minor) + Number(legs[1].amount_minor), 0, "legs net to zero");
        assert.equal((await post(`/api/finance/transactions/${legs[0].id}`, { amountMinor: 20_000 }, "PATCH")).response.status, 200);
        const after = await sql`select amount_minor from transactions where id in (${legs[0].id}, ${legs[1].id}) order by amount_minor`;
        assert.deepEqual(after.map((r) => Number(r.amount_minor)), [-20_000, 20_000], "editing one leg moves both");
        assert.equal((await post(`/api/finance/transactions/${legs[0].id}`, { amountMinor: 0 }, "PATCH")).response.status, 400);
        assert.equal((await post(`/api/finance/transactions/${randomUUID()}`, { amountMinor: 5 }, "PATCH")).response.status, 404);
        assert.equal((await request(`/api/finance/transactions/${legs[0].id}`, { method: "DELETE" })).response.status, 200);
        const [{ n: legsLeft }] = await sql`select count(*)::int as n from transactions where id in (${legs[0].id}, ${legs[1].id})`;
        assert.equal(legsLeft, 0, "deleting one leg removes the pair");
      }

      // Goals fed by finished workouts and completed tasks: all of them, or one routine / project.
      {
        const mk = (sourceType: string, sourceId: string, extra: object = {}) => post("/api/goals", {
          title: `Src ${sourceType} ${sourceId === userId ? "all" : "one"}`, targetValue: 50, startsOn: "2026-10-01", direction: "increase",
          sourceType, sourceId, aggregation: "count", cadence: "monthly", cadenceTarget: 5, ...extra,
        });
        const [rt] = await sql`insert into routines (user_id, name) values (${userId}, 'Src routine') returning id`;
        const [theirRt] = await sql`insert into routines (user_id, name) values (${stranger}, 'Theirs') returning id`;
        const [pr] = await sql`insert into projects (user_id, name) values (${userId}, 'Src project') returning id`;
        await sql`insert into workouts (user_id, routine_id, date, ended_at) values
          (${userId}, ${rt.id}, '2026-10-05', now()), (${userId}, ${rt.id}, '2026-10-06', now()),
          (${userId}, null, '2026-10-07', now()), (${userId}, ${rt.id}, '2026-10-08', null), (${stranger}, null, '2026-10-09', now())`;
        // 20:00 UTC on 31 Oct is already 1 Nov in Asia/Kolkata (set above): it must count for November.
        await sql`insert into tasks (user_id, project_id, title, status, completed_at) values
          (${userId}, ${pr.id}, 'in', 'done', '2026-10-10T10:00:00Z'), (${userId}, null, 'loose', 'done', '2026-10-11T10:00:00Z'),
          (${userId}, ${pr.id}, 'edge', 'done', '2026-10-31T20:00:00Z'), (${userId}, ${pr.id}, 'open', 'todo', null)`;
        for (const [type, id] of [["workout", userId], ["workout", rt.id], ["task", userId], ["task", pr.id]] as const) {
          assert.equal((await mk(type, id)).response.status, 201, `${type} goal`);
        }
        assert.equal((await mk("workout", theirRt.id)).response.status, 404, "another user's routine");
        assert.equal((await mk("task", stranger)).response.status, 404, "another user's id is not 'all'");
        assert.equal((await mk("workout", userId, { aggregation: "sum" })).response.status, 400);
        assert.equal((await mk("task", userId, { extraSourceIds: [randomUUID()] })).response.status, 400, "only habits combine");
        const oct = (await (await fetch(`${baseUrl}/goals/review?month=2026-10`, { headers: { cookie } })).text()).replace(/<[^>]+>/g, "");
        for (const [title, n] of [["Src workout all", 3], ["Src workout one", 2], ["Src task all", 2], ["Src task one", 1]] as const) {
          assert.match(oct, new RegExp(`${title}\\s*active\\s*Monthly target 5\\s*:?\\s*reached\\s*${n}\\b`), `${title} should be ${n} in October`);
        }
        // The week of Mon 31 Aug ends on 6 Sep: its later days count towards August's look-back.
        await sql`insert into workouts (user_id, date, ended_at) values (${userId}, '2026-09-02', now()), (${userId}, '2026-09-05', now())`;
        assert.equal((await mk("workout", userId, { title: "Weekly edge", startsOn: "2026-08-31", cadence: "weekly", cadenceTarget: 2 })).response.status, 201);
        const aug = (await (await fetch(`${baseUrl}/goals/review?month=2026-08`, { headers: { cookie } })).text()).replace(/<[^>]+>/g, "");
        assert.match(aug, /Weekly edge\s*active\s*Hit the weekly target of\s*2\s*in\s*1 of/);
        await sql`update routines set archived = true where id = ${rt.id}`;
        assert.equal((await mk("workout", rt.id)).response.status, 404, "a deleted routine is not a source");
        const goalsPage = await (await fetch(`${baseUrl}/goals`, { headers: { cookie } })).text();
        assert.match(goalsPage, /All finished workouts/);
        assert.match(goalsPage, /Src project/);
      }

      // Workouts written as text: saved once, editable, taggable, and reusable as a routine.
      {
        const wid = randomUUID();
        const put = (body: object) => post("/api/fitness/log", { id: wid, date: "2026-07-01", notes: "Bench 3x8 60kg\nFelt strong", ...body }, "PUT");
        assert.equal((await put({ name: "Text push", effort: 6, tags: "Push, #Chest, push", saveRoutine: true })).response.status, 201);
        assert.equal((await put({ name: "Text push", effort: 8, tags: "push", notes: "Bench 3x9 60kg", saveRoutine: true })).response.status, 200, "same id edits");
        const [w] = await sql`select w.notes, w.tags, w.perceived_effort, w.ended_at is not null as done, r.name, r.notes as routine from workouts w join routines r on r.id = w.routine_id where w.id = ${wid}`;
        assert.deepEqual([w.notes, w.tags, w.perceived_effort, w.done, w.name, w.routine], ["Bench 3x9 60kg", ["push"], 8, true, "Text push", "Bench 3x9 60kg"]);
        const [{ rts, xp }] = await sql`select (select count(*)::int from routines where user_id = ${userId} and name = 'Text push') as rts, (select count(*)::int from xp_events where source_id = ${wid}) as xp`;
        assert.deepEqual([rts, xp], [1, 1], "one routine, XP once");
        assert.equal((await put({ notes: "", name: "" })).response.status, 400);
        assert.equal((await put({ name: "", saveRoutine: true })).response.status, 400);
        assert.equal((await put({ date: "2999-01-01" })).response.status, 400);
        const [theirW] = await sql`insert into workouts (user_id, date) values (${stranger}, '2026-07-01') returning id`;
        assert.equal((await put({ id: theirW.id })).response.status, 409, "never someone else's");
        const [theirR] = await sql`insert into routines (user_id, name) values (${stranger}, 'X') returning id`;
        assert.equal((await put({ routineId: theirR.id })).response.status, 404);
        const page = async (path: string) => { const r = await fetch(`${baseUrl}${path}`, { headers: { cookie } }); assert.equal(r.status, 200, path); return r.text(); };
        assert.ok((await page("/fitness?tag=push")).includes(`/fitness/${wid}`));
        assert.match(await page("/fitness"), /Your routines[^]*Text push/);
        assert.ok(!(await page("/fitness?tag=nothing")).includes(`/fitness/${wid}`));
        assert.match(await page(`/fitness/${wid}`), /Bench 3x9 60kg/);
        await page(`/fitness/${wid}/edit`);
        assert.match(await page("/fitness/new"), /Text push/, "the routine is offered next time");
      }

      // Hobby time feeds a goal; active goals and running challenges show on Today and Review.
      {
        const [guitar] = await sql`insert into hobbies (user_id, name) values (${userId}, 'Guitar goal') returning id`;
        const [theirHobby] = await sql`insert into hobbies (user_id, name) values (${stranger}, 'Their drums') returning id`;
        await sql`insert into hobby_sessions (hobby_id, date, minutes) values (${guitar.id}, '2026-06-02', 90), (${guitar.id}, '2026-06-03', 30), (${guitar.id}, '2026-06-04', null)`;
        const goal = (sourceId: string, aggregation: string) => post("/api/goals", { title: "Fifty hours", targetValue: 50, startsOn: "2026-06-01", direction: "increase", sourceType: "hobby", sourceId, aggregation, cadence: "monthly", cadenceTarget: 2 });
        assert.equal((await goal(guitar.id, "sum")).response.status, 201);
        assert.equal((await goal(theirHobby.id, "sum")).response.status, 404);
        assert.equal((await goal(guitar.id, "latest")).response.status, 400);
        const june = (await (await fetch(`${baseUrl}/goals/review?month=2026-06`, { headers: { cookie } })).text()).replace(/<[^>]+>/g, "");
        assert.match(june, /Fifty hours\s*active\s*Monthly target 2\s*:?\s*reached\s*2\b/, "90 + 30 minutes is 2 hours");
        await sql`update goals set status = 'paused' where user_id = ${userId} and title <> 'Fifty hours'`;
        const todayHtml = await (await fetch(`${baseUrl}/`, { headers: { cookie } })).text();
        assert.match(todayHtml, /Fifty hours/, "active goals appear on Today");
        // The streak is days you logged something yourself, in your own time zone; imports and plans don't count.
        const iso = (n: number) => new Date(Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())) - n * 864e5).toISOString().slice(0, 10);
        const [streaker] = await sql`insert into users (email, password_hash, timezone, name) values ('streak@example.test', 'x', 'Asia/Kolkata', 'Streak') returning id`;
        const [sh] = await sql`insert into hobbies (user_id, name) values (${streaker.id}, 'H') returning id`;
        for (const n of [1, 2, 3, 6]) await sql`insert into hobby_sessions (hobby_id, date) values (${sh.id}, ${iso(n)})`;
        const [sa] = await sql`insert into accounts (user_id, name, type) values (${streaker.id}, 'A', 'cash') returning id`;
        await sql`insert into transactions (user_id, account_id, date, amount_minor, source) values (${streaker.id}, ${sa.id}, ${iso(4)}, -1, 'csv'), (${streaker.id}, ${sa.id}, ${iso(5)}, -1, 'csv')`;
        await sql`insert into events (user_id, title, starts_at) values (${streaker.id}, 'Plan', now())`;
        const streakCookie = `lt_session=${await new SignJWT({ userId: streaker.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(sessionSecret))}`;
        const home = async () => (await (await fetch(`${baseUrl}/`, { headers: { cookie: streakCookie } })).text()).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        assert.match(await home(), /\b3 days in a row/, "yesterday, the day before and the one before that");
        await sql`insert into hobby_sessions (hobby_id, date) values (${sh.id}, ${iso(0)})`;
        assert.match(await home(), /\b4 days in a row.*Your best run yet/);
        assert.match(await (await fetch(`${baseUrl}/track`, { headers: { cookie: streakCookie } })).text(), /Not started/);
        assert.match(todayHtml, /What did you spend on\?/, "money can be logged from Today");
        // The figure itself, not just that a card rendered: opening balance plus every transaction.
        const [first2] = await sql`select a.name, a.opening_balance_minor + coalesce((select sum(t.amount_minor) from transactions t where t.account_id = a.id), 0)::int as minor from accounts a where a.user_id = ${userId} and not a.archived and exists (select 1 from transactions t where t.account_id = a.id) order by a.sort limit 1`;
        const card = todayHtml.replaceAll("\\\"", '"').match(new RegExp(`"name":"${first2.name}"[^{}]*?"balanceMinor":(-?\\d+)`));
        assert.equal(Number(card?.[1]), first2.minor, "Today shows the true balance");
        assert.match(await (await fetch(`${baseUrl}/more`, { headers: { cookie } })).text(), /1 active/);
      }

      // Days off, levels, treats, amounts, deleting for good, recipes, food totals and the sheet behind the plus.
      {
        const me = randomUUID(), them = randomUUID();
        for (const id of [me, them]) await sql`insert into users (id, email, password_hash, timezone) values (${id}, ${`${id}@example.test`}, 'x', 'Asia/Kolkata')`;
        const as = async (id: string) => `lt_session=${await new SignJWT({ userId: id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(sessionSecret))}`;
        const mine = await as(me), theirs = await as(them);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const call = async (path: string, method = "GET", body?: unknown, who = mine): Promise<{ status: number; json: any }> => {
          const r = await fetch(`${baseUrl}${path}`, { method, headers: { cookie: who, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
          return { status: r.status, json: await r.json().catch(() => null) };
        };
        const [{ day }] = await sql<{ day: string }[]>`select (now() at time zone 'Asia/Kolkata')::date::text as day`;
        const ago = (n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
        const habit = async (name: string, extra: object = {}) => (await call("/api/habits", "POST", { name, schedule: { kind: "daily" }, targetValue: 1, difficulty: "easy", ...extra })).json.id as string;
        const log = (habitId: string, date: string, value: number, who = mine) => call("/api/habits/log", "POST", { habitId, date, value }, who);
        const row = async (id: string) => (await call("/api/habits/today")).json.habits.find((h: { id: string }) => h.id === id);
        const progress = async () => (await call("/api/habits/today")).json.progression;
        const xpOf = async (id: string) => Number((await sql`select coalesce(sum(e.amount), 0) as n from xp_events e join habit_logs l on l.id = e.source_id where l.habit_id = ${id}`)[0].n);

        // Part of 10,000 steps counts as part.
        const steps = await habit("Walk 10,000 steps", { unit: "steps", targetValue: 10_000 });
        await sql`update habits set created_at = now() - interval '9 days' where id = ${steps}`;
        assert.equal((await log(steps, day, 8_000)).status, 200);
        assert.deepEqual([(await row(steps)).value, (await row(steps)).progress, await xpOf(steps)], [8_000, 0.8, 8]);
        assert.equal((await progress()).perfectDays, 0, "part done is not a perfect day");
        await Promise.all([1, 2].map(() => log(steps, day, 10_000)));
        assert.deepEqual([await xpOf(steps), (await progress()).perfectDays], [15, 1], "coming back to a habit that slipped earns more, once");
        assert.equal((await progress()).areas.find((a: { area: string }) => a.area === "body").toNext, 35, "the area was worked out from the name");
        await log(steps, day, 0);
        assert.deepEqual([await xpOf(steps), (await progress()).totalXp, (await progress()).perfectDays], [0, 0, 0], "clearing it takes all of it back");

        // A goal with no number: notes are the record, and its reminder goes quiet once you write.
        {
          const uuid = () => crypto.randomUUID(), goalId = uuid(), noteId = uuid();
          const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
          const goal = { id: goalId, track: "notes", title: "Learn to dunk", startsOn: day };
          assert.deepEqual([(await call("/api/goals", "POST", goal)).status, (await call("/api/goals", "POST", goal)).status], [201, 200], "a retry is one goal");
          assert.equal((await call("/api/goals", "POST", goal, theirs)).status, 409);
          assert.equal((await call("/api/goals", "POST", { ...goal, id: uuid(), title: " " })).status, 400);
          const plan = async () => (await call("/api/reminders/plan")).json.items as { text: string; weekdays?: number[]; dates?: string[]; skip?: string }[];
          const remind = (body: object, who = mine) => call("/api/reminders", "POST", { timeOfDay: "18:00", ...body }, who);
          assert.equal((await remind({ kind: "goal", goalId }, theirs)).status, 404);
          assert.equal((await remind({ kind: "goal", goalId, weekdays: [weekday] })).status, 201);
          const about = async (text: string) => (await plan()).find((i) => i.text.includes(text));
          assert.deepEqual([(await about("dunk"))?.weekdays, (await about("dunk"))?.skip], [[weekday], undefined]);
          const note = (body: object, who = mine) => call(`/api/goals/${goalId}/notes`, "POST", { id: noteId, date: day, body: "Touched the rim", ...body }, who);
          assert.equal((await note({}, theirs)).status, 404);
          assert.equal((await note({ body: "  " })).status, 400);
          assert.equal((await note({ date: ago(-1) })).status, 400, "not for a day that hasn't come");
          assert.deepEqual([(await note({})).status, (await note({})).status], [201, 200], "a double tap is one note");
          assert.equal((await about("dunk"))?.skip, day, "written today: quiet until next time");
          assert.equal((await call("/api/quick")).json.goals[0].today, "Touched the rim");
          assert.equal((await call("/api/export?format=json")).json.data.goalNotes.length, 0, "private writing needs asking for");
          assert.equal((await call("/api/export?format=json&includeJournals=true")).json.data.goalNotes.length, 1);
          assert.equal((await call(`/api/goals/${goalId}/notes/${noteId}`, "DELETE", undefined, theirs)).status, 404);
          assert.equal((await call(`/api/goals/${goalId}/notes/${noteId}`, "DELETE")).status, 200);
          assert.equal((await about("dunk"))?.skip, undefined);
          await call(`/api/goals/${goalId}`, "PATCH", { status: "achieved" });
          assert.equal(await about("dunk"), undefined, "nothing left to remind about");
          assert.equal((await call(`/api/goals/${goalId}`, "DELETE")).status, 200);
          assert.equal((await sql`select 1 from reminders where goal_id = ${goalId}`).length, 0, "its reminder goes with it");

          // A project: only its owner can touch it, everything survives a double tap, and it never takes its tasks or goals with it.
          {
            const id = uuid(), taskId = uuid(), itsGoal = uuid(), logId = uuid(), url = `/api/projects/${id}`;
            const make = (who = mine) => call("/api/projects", "POST", { id, name: "Bookshelf", dueOn: day }, who);
            assert.deepEqual([(await make()).status, (await make()).status, (await make(theirs)).status], [201, 200, 409]);
            assert.equal((await call("/api/projects", "POST", { name: " " })).status, 400);
            assert.equal((await call("/api/tasks", "POST", { id: taskId, title: "Buy wood" })).status, 201);
            assert.equal((await call("/api/goals", "POST", { ...goal, id: uuid(), projectId: id }, theirs)).status, 404, "not into somebody else's project");
            assert.equal((await call("/api/goals", "POST", { ...goal, id: itsGoal, title: "Joinery", projectId: id })).status, 201);
            const item = (body: object, who = mine) => call(`${url}/items`, "PUT", { kind: "task", id: taskId, on: true, ...body }, who);
            assert.deepEqual([(await item({})).status, (await item({})).status, (await item({}, theirs)).status, (await item({ id: uuid() })).status, (await item({ kind: "habit" })).status], [200, 200, 404, 404, 400]);
            const [theirTask] = await sql`insert into tasks (user_id, title) values ((select id from users where id <> (select user_id from projects where id = ${id}) limit 1), 'Theirs') returning id`;
            assert.equal((await item({ id: theirTask.id })).status, 404, "nor somebody else's task into yours");
            await sql`delete from tasks where id = ${theirTask.id}`;
            const write = (body: object, who = mine) => call(`${url}/notes`, "POST", { id: logId, date: day, body: "Cut the sides", ...body }, who);
            assert.deepEqual([(await write({})).status, (await write({})).status, (await write({}, theirs)).status, (await write({ date: ago(-1) })).status, (await write({ body: " " })).status], [201, 200, 404, 400, 400]);
            assert.equal((await call("/api/export?format=json")).json.data.projectNotes.length, 0);
            assert.equal((await call("/api/export?format=json&includeJournals=true")).json.data.projectNotes.length, 1);
            assert.deepEqual([(await call(url, "PATCH", { finished: true }, theirs)).status, (await call(url, "PATCH", {})).status, (await call(url, "PATCH", { finished: true })).status], [404, 400, 200]);
            assert.deepEqual((await sql`select name, finished_on::text as on, due_on::text as due from projects where id = ${id}`)[0], { name: "Bookshelf", on: day, due: day }, "finishing it changes nothing else");
            await item({ kind: "goal", id: itsGoal, on: false });
            assert.equal((await sql`select project_id from goals where id = ${itsGoal}`)[0].project_id, null);
            const counts = uuid();
            assert.equal((await call("/api/goals", "POST", { id: counts, title: "Ten done", targetValue: 10, startsOn: day, direction: "increase", sourceType: "task", sourceId: id, aggregation: "count" })).status, 201);
            assert.equal((await call(`${url}/notes/${logId}`, "DELETE", undefined, theirs)).status, 404);
            assert.deepEqual([(await call(url, "DELETE", undefined, theirs)).status, (await call(url, "DELETE")).status], [404, 200]);
            assert.equal((await sql`select 1 from goal_links where source_id = ${id}`).length, 0, "nothing is left pointing at it");
            assert.equal((await sql`select 1 from project_notes where project_id = ${id}`).length, 0);
            assert.deepEqual((await sql`select project_id from tasks where id = ${taskId}`)[0], { project_id: null }, "the task stays");
            for (const g of [itsGoal, counts]) await call(`/api/goals/${g}`, "DELETE");
            await call(`/api/tasks/${taskId}`, "DELETE");
          }

          // A challenge rule kept by writing something.
          const challengeId = uuid();
          assert.equal((await call("/api/challenges", "POST", { id: challengeId, name: "Jump log", durationDays: 3, strictMode: false, rules: [{ label: "What I did", kind: "note" }] })).status, 201);
          const [rule] = await sql`select id from challenge_rules where challenge_id = ${challengeId}`;
          assert.equal((await remind({ kind: "challenge", challengeId })).status, 201);
          assert.deepEqual((await about("Jump log"))?.dates, [day, ago(-1), ago(-2)], "it stops on the last day");
          const write = async (text: string) => (await call(`/api/challenges/${challengeId}/today`, "POST", { date: day, logs: [{ ruleId: rule.id, note: text, done: true }] })).json.passed;
          assert.deepEqual([await write(" "), await write("Box jumps"), (await about("Jump log"))?.skip], [false, true, day], "blank is not done");
          assert.equal((await call(`/api/challenges/${challengeId}`, "DELETE")).status, 200);

          // Hobbies and measures, the same way.
          const [hobby] = await sql`insert into hobbies (user_id, name) select user_id, 'Guitar' from habits where id = ${steps} returning id`;
          const [series] = await sql`insert into metric_series (user_id, key, name) select user_id, 'mood_check', 'Mood check' from habits where id = ${steps} returning id`;
          assert.equal((await remind({ kind: "hobby", hobbyId: hobby.id })).status, 201);
          assert.equal((await remind({ kind: "measure", seriesId: series.id })).status, 201);
          assert.deepEqual([(await about("Guitar"))?.skip, (await about("Mood check"))?.skip], [undefined, undefined]);
          await sql`insert into hobby_sessions (hobby_id, date) values (${hobby.id}, ${day})`;
          await sql`insert into metric_points (series_id, date, value) values (${series.id}, ${day}, 7)`;
          assert.deepEqual([(await about("Guitar"))?.skip, (await about("Mood check"))?.skip], [day, day]);
          await sql`delete from hobbies where id = ${hobby.id}`; await sql`delete from metric_series where id = ${series.id}`;
          assert.deepEqual(await plan(), []);
          await assert.rejects(sql`insert into reminders (user_id, kind, time_of_day) select user_id, 'goal', '08:00' from habits where id = ${steps}`, /reminders_target_ck/);
        }

        // Rest is said beforehand and is free; the day still can't be claimed afterwards.
        const rest = (body: object, who = mine) => call("/api/habits/rest", "POST", { from: day, to: day, rest: true, ...body }, who);
        assert.equal((await rest({ habitId: steps, from: ago(1), to: ago(1) })).status, 400);
        assert.equal((await rest({ habitId: steps, to: ago(-61) })).status, 400);
        assert.equal((await rest({ habitId: steps }, theirs)).status, 404);
        for (let i = 0; i < 2; i++) assert.equal((await rest({ habitId: steps })).status, 200);
        assert.equal((await row(steps)).resting, true);
        assert.equal((await call("/api/reminders", "POST", { kind: "habit", habitId: steps, timeOfDay: "08:00" })).status, 201);
        const nudges = (await call("/api/reminders/plan")).json.items;
        assert.ok(nudges.length === 1 && !nudges[0].dates.includes(day) && nudges[0].dates.includes(ago(-1)), "resting keeps the phone quiet, today only");
        await rest({ habitId: steps, rest: false });
        assert.equal((await row(steps)).resting, false);

        // A free day has to be earned, covers one missed day, and joins the streak back up.
        for (const n of [4, 3, 1]) await log(steps, ago(n), 10_000);
        assert.equal((await row(steps)).currentStreak, 1);
        // Moments: what you hold and nobody else's. Worked out each time, so undoing it takes it away.
        const held = async (who = mine) => { const r = await call("/api/moments", "GET", undefined, who); assert.equal(r.status, 200); return (r.json.moments as { key: string }[]).map((m) => m.key); };
        const built = randomUUID(), key = `project:${built}`;
        assert.equal((await call("/api/projects", "POST", { id: built, name: "Shed" })).status, 201);
        assert.ok(!(await held()).includes(key));
        await sql`update projects set finished_on = current_date where id = ${built}`;
        assert.ok((await held()).includes(key));
        // A goal its own number carries over the line counts, though nobody marked it.
        const filled = randomUUID();
        assert.equal((await call("/api/goals", "POST", { id: filled, title: "Walk once", targetValue: 1, startsOn: ago(20), direction: "increase", sourceType: "habit", sourceId: steps, aggregation: "count" })).status, 201);
        assert.ok((await held()).includes(`goal:${filled}`));
        assert.equal((await call(`/api/goals/${filled}`, "DELETE")).status, 200);
        assert.ok(!(await held(theirs)).includes(key));
        assert.equal((await call(`/api/projects/${built}`, "DELETE")).status, 200);
        assert.ok(!(await held()).includes(key));
        const free = (date: string, method = "POST", who = mine) => call("/api/free-days", method, { date }, who);
        await sql`delete from xp_events where user_id = ${me}`;
        assert.equal((await free(ago(2))).status, 409, "none earned yet");
        await sql`insert into xp_events (user_id, source_type, amount, reason) values (${me}, 'manual', 60, 'test')`;
        assert.equal((await progress()).freeDays, 1);
        assert.equal((await free(ago(1))).status, 400, "nothing was missed yesterday");
        const both = await Promise.all([free(ago(2)), free(ago(5))]);
        assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "one free day can't be spent twice at once");
        await sql`delete from free_days where user_id = ${me}`;
        await free(ago(2));
        assert.equal((await row(steps)).currentStreak, 3);
        assert.equal((await free(ago(2), "DELETE", theirs)).status, 404);
        assert.equal((await free(ago(2), "DELETE")).status, 200);
        assert.deepEqual([(await row(steps)).currentStreak, (await progress()).freeDays], [1, 1], "and it can be taken back");

        // Treats cost coins, once per tap, and never a level.
        const treat = randomUUID(), claim = randomUUID(), level = (await progress()).level;
        assert.equal((await call("/api/rewards", "POST", { id: treat, name: "Episode", cost: 40 })).status, 201);
        assert.equal((await call(`/api/rewards/${treat}`, "POST", { claimId: claim }, theirs)).status, 404);
        assert.deepEqual((await Promise.all([1, 2].map(() => call(`/api/rewards/${treat}`, "POST", { claimId: claim })))).map((r) => r.status), [200, 200]);
        assert.deepEqual([(await progress()).coins, (await progress()).level], [20, level]);
        assert.equal((await call(`/api/rewards/${treat}`, "POST", { claimId: randomUUID() })).status, 409, "not enough left");
        assert.equal((await call(`/api/rewards/claims/${claim}`, "DELETE", undefined, theirs)).status, 404);
        assert.equal((await call(`/api/rewards/claims/${claim}`, "DELETE")).status, 200);
        assert.equal((await progress()).coins, 60);
        assert.equal((await fetch(`${baseUrl}/levels`, { headers: { cookie: mine } })).status, 200);

        // The story: a chapter waits its turn, a boss falls only when its health is gone, and pays once.
        const tale = (body: object, who = mine) => call("/api/story", "POST", body, who);
        assert.equal((await tale({ action: "open", story: "twice", step: 2 })).status, 409, "nothing chosen yet");
        assert.equal((await tale({ action: "choose", story: "nope" })).status, 400);
        for (let i = 0; i < 2; i++) assert.equal((await tale({ action: "choose", story: "twice" })).status, 200);
        for (const on of [false, true]) {
          assert.equal((await tale({ action: "look", on })).status, 200);
          assert.equal((await sql`select story_look from user_preferences where user_id = ${me}`)[0].story_look, on);
        }
        assert.equal((await tale({ action: "look", on: "yes" })).status, 400);
        assert.equal((await tale({ action: "open", story: "twice", step: 2 })).status, 409, "a new chapter takes a week");
        await sql`update story_steps set opened_on = ${ago(8)} where user_id = ${me}`;
        const lived = (n: number) => sql`insert into ideas (user_id, title, created_at) select ${me}, 'Seen', now() - make_interval(days => d) from generate_series(1, ${n}) d`;
        await lived(5);
        assert.equal((await tale({ action: "open", story: "twice", step: 3 })).status, 409, "no skipping ahead");
        assert.deepEqual((await Promise.all([1, 2].map(() => tale({ action: "open", story: "twice", step: 2 })))).map((r) => r.status), [200, 200]);
        assert.equal((await sql`select count(*)::int as n from story_steps where user_id = ${me}`)[0].n, 2, "two taps open one chapter");
        assert.equal((await tale({ action: "win", story: "twice", step: 2 })).status, 409, "no boss here");
        await sql`insert into story_steps (user_id, story, step, opened_on) values (${me}, 'twice', 4, ${ago(1)})`;
        assert.equal((await tale({ action: "win", story: "twice", step: 4 })).status, 409, "it still has some fight left");
        assert.equal((await fetch(`${baseUrl}/story`, { headers: { cookie: mine } })).status, 200);
        await sql`update story_steps set opened_on = ${ago(40)} where user_id = ${me} and step = 4`;
        await lived(39);
        const coins = (await progress()).coins;
        for (let i = 0; i < 2; i++) assert.equal((await tale({ action: "win", story: "twice", step: 4 })).status, 200);
        assert.equal((await progress()).coins, coins + 100, "a boss pays once");
        assert.equal((await tale({ action: "win", story: "burden", step: 4 })).status, 409, "a page left open on another story changes nothing");
        assert.equal((await tale({ action: "win", story: "twice", step: 4 }, theirs)).status, 409, "and only in your own story");
        assert.equal((await tale({ action: "choose", story: "off" })).status, 200);
        assert.equal((await tale({ action: "choose", story: "twice" })).status, 200);
        assert.equal((await sql`select max(step) as n from story_steps where user_id = ${me}`)[0].n, 4, "your place is kept");
        assert.equal((await fetch(`${baseUrl}/story`, { headers: { cookie: mine } })).status, 200);
        await sql`delete from ideas where user_id = ${me} and title = 'Seen'`;
        await sql`delete from xp_events where user_id = ${me} and reason like 'boss:%'`;

        // Deleting for good: only your own, with what hangs off it, and no goal left pointing at nothing.
        const series = randomUUID(), goalOn = async (sourceType: string, sourceId: string) => assert.equal((await call("/api/goals", "POST", { title: "G", targetValue: 5, startsOn: day, direction: "increase", sourceType, sourceId, aggregation: sourceType === "metric_series" ? "latest" : "count" })).status, 201, sourceType);
        assert.equal((await call("/api/metrics", "POST", { id: series, name: "Steps", unit: "steps" })).status, 201);
        assert.equal((await call(`/api/metrics/${series}/points`, "POST", { points: [{ date: day, value: 5 }] })).status, 200);
        assert.equal((await call(`/api/metrics/${series}`, "PATCH", { name: "Paces" })).status, 200);
        assert.equal((await sql`select key from metric_series where id = ${series}`)[0].key, "steps", "a new name leaves what feeds it alone");
        const second = randomUUID();
        assert.equal((await call("/api/metrics", "POST", { id: second, name: "Weight" })).status, 201);
        assert.equal((await call(`/api/metrics/${second}`, "PATCH", { name: "Steps" })).status, 409);

        // Part of the way there isn't the habit done, for a goal; and its XP stays put once the habit is gone.
        await log(steps, day, 8_000);
        const [doneHere] = await sql`select count(*)::int as n from habit_logs where habit_id = ${steps} and value >= 10000`;
        await call("/api/goals", "POST", { title: "Whole days", targetValue: 50, startsOn: ago(30), direction: "increase", sourceType: "habit", sourceId: steps, aggregation: "count" });
        assert.match((await (await fetch(`${baseUrl}/goals`, { headers: { cookie: mine } })).text()).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), new RegExp(`Whole days.{0,200}?\\b${doneHere.n}\\b[^0-9]{1,20}50\\b`), "8,000 of 10,000 steps doesn't count");
        const areaXp = async () => (await sql`select coalesce(area::text, '') as area, sum(amount)::int as xp from xp_events where user_id = ${me} and source_type = 'habit_log' group by 1 order by 1`).map((r) => ({ ...r }));
        await log(steps, day, 10_000);
        const [{ area: stepArea }] = await sql`select area from habits where id = ${steps}`, before = await areaXp();
        assert.ok(before.length, "ticking earned something");
        await goalOn("metric_series", series); await goalOn("habit", steps);
        const challenge = (await call("/api/challenges", "POST", { name: "C", durationDays: 3, strictMode: false, rules: [{ label: "R", kind: "bool", targetValue: null, unit: null }] })).json.id;
        const hobby = randomUUID(), food = randomUUID(), fund = randomUUID(), empty = randomUUID(), used = randomUUID();
        assert.equal((await call("/api/hobbies", "POST", { id: hobby, name: "Chess" })).status, 201);
        await sql`insert into foods (id, user_id, name, serving_size, serving_unit, kcal) values (${food}, ${me}, 'Dal', 100, 'g', 120)`;
        await sql`insert into investments (id, user_id, name, kind) values (${fund}, ${me}, 'Fund', 'sip')`;
        for (const id of [empty, used]) assert.equal((await call("/api/finance/accounts", "POST", { id, name: id.slice(0, 6), type: "cash", openingBalanceMinor: 0 })).status, 201);
        await sql`insert into transactions (user_id, account_id, date, amount_minor) values (${me}, ${used}, ${day}, -100)`;
        const [session] = await sql`insert into study_sessions (user_id, intention, status, plan_json, started_at) values (${me}, 'S', 'running', '{}', now()) returning id`;
        assert.equal((await call(`/api/study/sessions/${session.id}`, "DELETE")).status, 409, "end it first");
        await sql`update study_sessions set status = 'completed' where id = ${session.id}`;
        assert.equal((await call(`/api/finance/accounts/${used}?forever=1`, "DELETE")).status, 409, "an account with entries is kept");
        for (const path of [`metrics/${series}`, `challenges/${challenge}`, `hobbies/${hobby}`, `food/foods/${food}?forever=1`, `finance/investments/${fund}`, `finance/accounts/${empty}?forever=1`, `study/sessions/${session.id}`, `habits/${steps}?forever=1`]) {
          assert.equal((await call(`/api/${path}`, "DELETE", undefined, theirs)).status, 404, `not theirs: ${path}`);
          assert.equal((await call(`/api/${path}`, "DELETE")).status, 200, path);
          assert.equal((await call(`/api/${path}`, "DELETE")).status, 404, `gone: ${path}`);
        }
        const [left] = await sql`select (select count(*)::int from goal_links l join goals g on g.id = l.goal_id where g.user_id = ${me}) as links, (select count(*)::int from metric_points where series_id = ${series}) as points, (select count(*)::int from habit_logs where habit_id = ${steps}) as logs`;
        assert.deepEqual({ ...left }, { links: 0, points: 0, logs: 0 });
        assert.deepEqual(await areaXp(), [{ area: stepArea, xp: before.reduce((s, r) => s + Number(r.xp), 0) }], "deleting the habit moves no XP");
        assert.equal((await fetch(`${baseUrl}/goals`, { headers: { cookie: mine } })).status, 200, "goals that lost their source still open");

        // Recipes.
        const recipe = randomUUID(), dal = { id: recipe, name: "Dal 100%", ingredients: "1 cup dal\nSalt", method: "Boil\nTemper", tags: ["Dinner", "dinner "], link: "https://example.test/dal" };
        assert.deepEqual([(await call("/api/food/recipes", "POST", dal)).status, (await call("/api/food/recipes", "POST", dal)).status, (await call("/api/food/recipes", "POST", dal, theirs)).status], [201, 200, 409]);
        assert.equal((await call("/api/food/recipes", "POST", { name: "Bad", link: "javascript:alert(1)" })).status, 400);
        const list = async (q: string) => (await (await fetch(`${baseUrl}/food?${q}`, { headers: { cookie: mine } })).text()).includes(`/food/recipes/${recipe}`);
        assert.deepEqual([await list("q=100%25"), await list("q=SALT"), await list("tag=dinner"), await list("q=1_0"), await list("tag=lunch")], [true, true, true, false, false]);
        assert.equal((await fetch(`${baseUrl}/food/recipes/${recipe}`, { headers: { cookie: theirs } })).status, 404);
        assert.equal((await call(`/api/food/recipes/${recipe}`, "PATCH", { ...dal, id: undefined, name: "Dal" }, theirs)).status, 404);
        assert.equal((await call(`/api/food/recipes/${recipe}`, "DELETE")).status, 200);

        // A day's totals copied from another app: replaced, not added to.
        assert.equal((await call("/api/food/day", "PUT", { date: ago(-1), kcal: 1 })).status, 400);
        assert.equal((await call("/api/food/day", "PUT", { date: day })).status, 400);
        for (const kcal of [1500, 1900]) assert.equal((await call("/api/food/day", "PUT", { date: day, kcal, proteinG: 120 })).status, 200);
        const eaten = (await call(`/api/food/day?date=${day}`)).json.totals;
        assert.deepEqual([eaten.totals.kcal, eaten.totals.proteinG], [1900, 120]);

        // The plus shows what is live, and remembers what you hid.
        const water = await habit("Water", { unit: "glasses", targetValue: 8 });
        let quick = (await call("/api/quick")).json;
        assert.deepEqual([quick.habits.map((h: { id: string }) => h.id), quick.macros[day].kcal, quick.hidden], [[water], 1900, []]);
        assert.equal((await call("/api/quick", "PUT", { hidden: ["<script>"] })).status, 400);
        // Home keeps your parts beside the plus's, and neither save touches the other.
        assert.equal((await call("/api/home", "PUT", { parts: ["horoscope"] })).status, 400);
        assert.equal((await call("/api/home", "PUT", { parts: ["money", "-habits"] })).status, 200);
        assert.equal((await call("/api/home", "PUT", { parts: [] })).status, 200);
        assert.equal((await call("/api/quick", "PUT", { hidden: [`habit:${water}`, "money"] })).status, 200);
        quick = (await call("/api/quick")).json;
        assert.deepEqual(quick.hidden, [`habit:${water}`, "money"]);
        assert.equal((await call("/api/quick", "PUT", { links: ["https://example.com"] })).status, 400);
        assert.equal((await call("/api/quick", "PUT", { order: ["money"], links: ["fitness", "notes"] })).status, 200);
        quick = (await call("/api/quick")).json;
        assert.deepEqual([quick.order[0], quick.order.length, quick.links, quick.hidden], ["money", 7, ["fitness", "notes"], [`habit:${water}`, "money"]], "saving one setting leaves the others");
        assert.deepEqual((await call("/api/quick", "GET", undefined, theirs)).json.links, []);
        assert.deepEqual((await call("/api/quick", "GET", undefined, theirs)).json.habits, []);
        const kept = (await call("/api/export?format=json")).json.data;
        assert.deepEqual([kept.macroDays.length, kept.rewards.length, kept.recipes.length], [1, 1, 0]);
        for (const path of ["quick", "food/recipes", "rewards", "free-days", "habits/rest"]) assert.equal((await fetch(`${baseUrl}/api/${path}`, { method: path === "quick" ? "GET" : "POST" })).status, 401, path);
      }

      // Regular money: one tap records it the right way round, once, and can be taken back completely.
      {
        const [u] = await sql`insert into users (email, password_hash, timezone, name) values ('money@example.test', 'x', 'Asia/Kolkata', 'M') returning id`;
        const own = `lt_session=${await new SignJWT({ userId: u.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(sessionSecret))}`;
        const call = async (path: string, method = "GET", body?: unknown) => {
          const res = await fetch(`${baseUrl}${path}`, { method, headers: { cookie: own, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
          const text = await res.text();
          return { status: res.status, text, json: () => JSON.parse(text) as Record<string, string> };
        };
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()), monthStart = `${day.slice(0, 7)}-01`;
        const acc = async (name: string, type: string, opening: number, extra = {}) => { const r = await call("/api/finance/accounts", "POST", { name, type, openingBalanceMinor: opening, ...extra }); assert.equal(r.status, 201, r.text); return r.json().id; };
        const hdfc = await acc("HDFC", "checking", 1_000_000, { keepMinimumMinor: 500_000 }), icici = await acc("ICICI", "savings", 200_000), wallet = await acc("Wallet", "cash", 50_000), card = await acc("Regalia", "credit_card", -30_000);
        const fund = (await call("/api/finance/investments", "POST", { name: "Index", kind: "sip" })).json().id;
        const add = (b: object) => call("/api/finance/bills", "POST", { accountId: hdfc, cadence: "monthly", dayOfMonth: Number(day.slice(8)), name: "x", amountMinor: 100, ...b });
        const salary = (await add({ kind: "salary", name: "Pay", amountMinor: 5_000_000 })).json().id, sip = (await add({ kind: "sip", name: "Index SIP", amountMinor: 300_000, investmentId: fund })).json().id;
        assert.equal((await add({ kind: "salary", investmentId: fund })).status, 400, "only a SIP feeds an investment");
        assert.equal((await add({ kind: "gift" })).status, 400);
        const [theirs] = await sql`insert into investments (user_id, name, kind) values (${stranger}, 'Their fund', 'sip') returning id`;
        assert.equal((await add({ kind: "sip", investmentId: theirs.id })).status, 404);
        {
          // A SIP that names no investment starts one, once, and undoing it takes the money back out.
          const loose = (await add({ kind: "sip", name: "Loose SIP", amountMinor: 100_000 })).json().id;
          const its = async () => (await sql`select i.id, (select coalesce(sum(amount_minor), 0)::int from investment_entries e where e.investment_id = i.id) as put, (select investment_id from recurring_bills where id = ${loose}) as linked from investments i where i.name = 'Loose SIP'`);
          assert.equal((await its()).length, 0);
          assert.equal((await call(`/api/finance/bills/${loose}/pay`, "POST", { dueOn: day })).status, 201);
          const [one, ...more] = await its();
          assert.deepEqual([one.put, one.linked, more.length], [100_000, one.id, 0]);
          assert.equal((await call(`/api/finance/bills/${loose}/pay`, "DELETE", { dueOn: day })).status, 200);
          assert.equal((await its())[0].put, 0);
          await sql`delete from recurring_bills where id = ${loose}`; await sql`delete from investments where id = ${one.id}`;
        }
        const balance = async (id: string) => Number((await sql`select opening_balance_minor + coalesce((select sum(amount_minor) from transactions where account_id = ${id}), 0) as b from accounts where id = ${id}`)[0].b);
        const invested = async () => Number((await sql`select coalesce(sum(amount_minor), 0) as s from investment_entries where investment_id = ${fund}`)[0].s);

        const both = await Promise.all([1, 2].map(() => call(`/api/finance/bills/${salary}/pay`, "POST", { dueOn: day, amountMinor: 5_200_000 })));
        assert.deepEqual(both.map((r) => r.status).sort(), [201, 409], "a double tap is one salary");
        assert.equal(await balance(hdfc), 6_200_000, "salary comes in, at the amount it really was");
        assert.equal((await call(`/api/finance/bills/${sip}/pay`, "POST", { dueOn: day })).status, 201);
        assert.deepEqual([await balance(hdfc), await invested()], [5_900_000, 300_000], "a SIP leaves the bank and lands in the investment");
        const spent = async () => (await call("/finance")).text.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").match(/Spent (₹\S+) Invested/)?.[1];
        assert.match(await spent() ?? "", /^₹0(\.00)?$/, "a SIP is invested, not spent");

        // Investing, in one step: it leaves the bank and lands in the investment, once, and moves together after that.
        {
          const start = [await balance(icici), await invested()], id = crypto.randomUUID();
          const put = (b: object) => call("/api/finance/invest", "POST", { id, date: day, amountMinor: 40_000, accountId: icici, investmentId: fund, ...b });
          const moved = async () => [await balance(icici) - start[0], await invested() - start[1]];
          assert.deepEqual((await Promise.all([put({}), put({})])).map((r) => r.status).sort(), [200, 201], "a double tap is one investment");
          assert.deepEqual(await moved(), [-40_000, 40_000]);
          assert.match(await spent() ?? "", /^₹0(\.00)?$/, "invested, not spent");
          assert.equal((await call(`/api/finance/transactions/${id}`, "PATCH", { amountMinor: 50_000 })).status, 200);
          assert.deepEqual(await moved(), [-50_000, 50_000], "correcting one corrects both");
          const page = (await call("/finance/investments")).text.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
          assert.match(page, /₹3,500(\.00)? put in over the last twelve months/, "the SIP and this, each counted once");
          assert.equal((await call(`/api/finance/transactions/${id}`, "DELETE")).status, 200);
          assert.deepEqual(await moved(), [0, 0], "deleting takes both back");
          const [notMine] = await sql`insert into accounts (user_id, name, type) values (${stranger}, 'Theirs 3', 'cash') returning id`;
          const fresh = () => ({ id: crypto.randomUUID() });
          assert.equal((await put({ ...fresh(), accountId: notMine.id })).status, 404);
          assert.equal((await put({ ...fresh(), investmentId: theirs.id })).status, 404);
          assert.equal((await put({ ...fresh(), name: "Both" })).status, 400);
          const gold = [fresh(), fresh()];
          for (const [i, name] of ["Gold", " gold "].entries()) assert.equal((await put({ ...gold[i], investmentId: undefined, name })).status, 201);
          assert.equal((await sql`select count(*)::int as n from investments where user_id = ${u.id} and lower(name) = 'gold'`)[0].n, 1, "the same name is the same investment");
          for (const g of gold) assert.equal((await call(`/api/finance/transactions/${g.id}`, "DELETE")).status, 200);

          // Setting money aside by name, and subscriptions finding their budget by themselves.
          for (const [name, amountMinor] of [["Protein", 300_000], ["protein", 350_000], ["Subscriptions", 100_000]] as const) assert.equal((await call("/api/finance/budgets", "PUT", { name, amountMinor })).status, 200, name);
          assert.deepEqual((await sql`select c.name, b.amount_minor as minor from budgets b join categories c on c.id = b.category_id where b.user_id = ${u.id} order by c.name`).map((r) => ({ ...r })), [{ name: "Protein", minor: 350_000 }, { name: "Subscriptions", minor: 100_000 }]);
          assert.equal((await call("/api/finance/budgets", "PUT", { name: "  ", amountMinor: 5 })).status, 400);
          const tv = (await add({ kind: "subscription", name: "TV", amountMinor: 20_000 })).json().id;
          assert.equal((await call(`/api/finance/bills/${tv}/pay`, "POST", { dueOn: day })).status, 201);
          const money = (await call("/finance")).text.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
          assert.match(money, /Subscriptions ₹800(\.00)? left of ₹1,000/, "paying it uses its budget up");
          assert.equal((await call(`/api/finance/bills/${tv}/pay`, "DELETE", { dueOn: day })).status, 200);
          assert.equal((await call(`/api/finance/bills/${tv}`, "DELETE")).status, 200);
        }

        // Tags on spending, and the wish list.
        {
          const buy = async (payee: string, amountMinor: number, extra = {}) => { const r = await call("/api/finance/transactions", "POST", { kind: "expense", accountId: icici, date: day, amountMinor, payee, ...extra }); assert.equal(r.status, 201, r.text); return r.json().id; };
          const tagsOf = async (id: string) => (await sql`select tags from transactions where id = ${id}`)[0].tags;
          const lunch = await buy("Swiggy", 20_000, { tags: "Food, #office" }), snack = await buy("Swiggy", 10_000);
          assert.deepEqual(await tagsOf(lunch), ["food", "office"]);
          const [notMine] = await sql`insert into accounts (user_id, name, type) values (${stranger}, 'Theirs 2', 'cash') returning id`;
          const [theirTx] = await sql`insert into transactions (user_id, account_id, date, amount_minor) values (${stranger}, ${notMine.id}, ${day}, -500) returning id`;
          const tagAll = () => call("/api/finance/transactions/tags", "POST", { ids: [lunch, snack, theirTx.id], tags: "food, delivery" });
          for (let i = 0; i < 2; i++) assert.equal((await tagAll()).json().tagged, 2, "only your own are tagged");
          assert.deepEqual([await tagsOf(lunch), await tagsOf(snack), await tagsOf(theirTx.id)], [["food", "office", "delivery"], ["food", "delivery"], []], "adding twice changes nothing and keeps what was there");
          assert.equal((await call("/api/finance/transactions/tags", "POST", { ids: [lunch], tags: " , " })).status, 400);
          await sql`update transactions set tags = ${Array.from({ length: 10 }, (_, i) => `t${i}`)} where id = ${snack}`;
          assert.equal((await call("/api/finance/transactions/tags", "POST", { ids: [lunch, snack], tags: "late" })).status, 409, "a full one is said out loud");
          assert.equal((await tagsOf(lunch)).length, 3, "and then nothing is tagged");
          assert.equal((await call(`/api/finance/transactions/${lunch}`, "PATCH", { note: "x" })).status, 200);
          assert.equal((await tagsOf(lunch)).length, 3, "an edit that doesn't mention tags keeps them");
          assert.equal((await call(`/api/finance/transactions/${lunch}`, "PATCH", { tags: "" })).status, 200);
          assert.deepEqual(await tagsOf(lunch), []);
          for (const q of ["", "?by=tag&pick=food", "?by=shop&when=all&pick=swiggy", "?when=2027-99&by=nope&pick=x&pick=y", "?by=toString", "?when=12m&by=tag&pick="]) assert.equal((await call(`/finance/spending${q}`)).status, 200, q);

          const wishId = crypto.randomUUID(), later = crypto.randomUUID(), wish = { id: wishId, name: "Headphones", priceMinor: 30_000 };
          assert.deepEqual([(await call("/api/finance/wishes", "POST", wish)).status, (await call("/api/finance/wishes", "POST", wish)).status], [201, 200]);
          assert.equal((await call("/api/finance/wishes", "POST", { id: later, name: "Desk", priceMinor: 50_000 })).status, 201);
          assert.equal((await call("/api/finance/wishes", "POST", { ...wish, id: crypto.randomUUID(), priceMinor: 0 })).status, 400);
          for (const monthlyMinor of [5_000, 10_000]) assert.equal((await call("/api/finance/wishes/budget", "PUT", { monthlyMinor })).status, 200);
          assert.equal((await call("/api/finance/wishes/budget", "PUT", { monthlyMinor: 0 })).status, 400);
          assert.equal((await call(`/api/finance/wishes/${later}`, "PATCH", { first: true, savedMinor: 1_000 })).status, 200);
          const aside = await Promise.all([1_500, 1_250].map((savedMinor) => call(`/api/finance/wishes/${later}`, "PATCH", { savedMinor, wasMinor: 1_000 })));
          assert.deepEqual(aside.map((r) => r.status).sort(), [200, 409], "two screens can't overwrite each other's saving");
          assert.deepEqual((await sql`select name from wishes where user_id = ${u.id} order by sort`).map((r) => r.name), ["Desk", "Headphones"]);
          assert.match((await call("/finance/wishes")).text, /Headphones/);
          const theirWish = crypto.randomUUID();
          await sql`insert into wishes (id, user_id, name, price_minor) values (${theirWish}, ${stranger}, 'Car', 100)`;
          for (const [path, method, body] of [["", "PATCH", { savedMinor: 1 }], ["", "DELETE", undefined], ["/buy", "POST", { id: crypto.randomUUID(), accountId: icici, amountMinor: 1 }], ["/buy", "DELETE", undefined]] as const) assert.equal((await call(`/api/finance/wishes/${theirWish}${path}`, method, body)).status, 404, `${method} ${path}`);

          const before = await balance(icici);
          assert.equal((await call(`/api/finance/wishes/${wishId}/buy`, "POST", { id: crypto.randomUUID(), accountId: notMine.id, amountMinor: 1 })).status, 404);
          const purchase = crypto.randomUUID(), taps = await Promise.all([purchase, crypto.randomUUID()].map((id) => call(`/api/finance/wishes/${wishId}/buy`, "POST", { id, accountId: icici, amountMinor: 28_000 })));
          assert.deepEqual(taps.map((r) => r.status).sort(), [201, 409], "bought once");
          assert.equal(await balance(icici), before - 28_000, "at what it really cost");
          assert.equal((await call(`/api/finance/wishes/${wishId}/buy`, "DELETE")).status, 200);
          assert.equal((await call(`/api/finance/wishes/${wishId}/buy`, "DELETE")).status, 404);
          assert.equal(await balance(icici), before, "undo takes the purchase back");
          assert.equal((await sql`select transaction_id from wishes where id = ${wishId}`)[0].transaction_id, null, "and it is wanted again");
          assert.equal((JSON.parse((await call("/api/export")).text).data?.wishes ?? JSON.parse((await call("/api/export")).text).wishes)?.length, 2, "the export has them");
          for (const id of [lunch, snack]) assert.equal((await call(`/api/finance/transactions/${id}`, "DELETE")).status, 200);
          for (const id of [wishId, later]) assert.equal((await call(`/api/finance/wishes/${id}`, "DELETE")).status, 200);
        }

        // Storage is derived on each read, in the owner's time zone, and never leaks another person's rows.
        {
          await sql`insert into user_preferences (user_id, storage_days) values (${u.id}, 30)
            on conflict (user_id) do update set storage_days = 30`;
          await sql`insert into tasks (user_id, title, status, completed_at, created_at) values
            (${u.id}, 'Storage forty days', 'done', ${day}::date - 40 + interval '12 hours', now()),
            (${u.id}, 'Storage finished today', 'done', ${day}::date + interval '12 hours', now()),
            (${u.id}, 'Storage still open', 'todo', null, ${day}::date - 100 + interval '12 hours'),
            (${stranger}, 'Storage another user', 'done', ${day}::date - 40 + interval '12 hours', now())`;
          const page = async (path: string) => {
            const result = await call(path);
            assert.equal(result.status, 200, path);
            return result.text;
          };
          const everyday = await page("/tasks"), stored = await page("/storage?kind=tasks");
          assert.doesNotMatch(everyday, /Storage forty days/);
          assert.match(stored, /Storage forty days/);
          assert.match(everyday, /Storage finished today/);
          assert.doesNotMatch(stored, /Storage finished today/);
          assert.match(everyday, /Storage still open/);
          assert.doesNotMatch(stored, /Storage still open/);
          assert.doesNotMatch(everyday, /Storage another user/);
          assert.doesNotMatch(stored, /Storage another user/);
          assert.doesNotMatch(await page("/storage?kind=tasks&q=%25"), /Storage forty days/, "% is text, not a wildcard");
          for (const path of [
            "/storage?kind=nope&kind=tasks&q=x&q=y&show=50.5",
            "/storage?kind=__proto__&show=Infinity",
            "/storage?kind=constructor&show=-1",
            "/goals?stored=nope&stored=1",
            "/challenges?stored=1&stored=0",
            "/ideas?stored=__proto__",
          ]) assert.equal((await call(path)).status, 200, path);

          await sql`update user_preferences set storage_days = 0 where user_id = ${u.id}`;
          assert.match(await page("/tasks"), /Storage forty days/);
          assert.doesNotMatch(await page("/storage?kind=tasks"), /Storage forty days/);
          await sql`update user_preferences set storage_days = 30 where user_id = ${u.id}`;
        }

        // The plan the phone keeps for when Atlas is closed.
        const plan = async () => ((await call("/api/reminders/plan")).json() as unknown as { items: { id: string; text: string; time: string; path: string; dates?: string[]; weekdays?: number[]; skip?: string }[] }).items;
        for (const kind of ["money", "birthday", "streak"]) assert.equal((await call("/api/reminders", "POST", { kind, timeOfDay: "09:00" })).status, 201, kind);
        assert.equal((await call("/api/reminders", "POST", { kind: "money", timeOfDay: "10:00" })).status, 409, "one of each");
        const [, mm, dd] = day.split("-").map(Number);
        assert.equal((await call("/api/special-days", "POST", { kind: "birthday", name: "Ravi", month: mm, day: dd, year: 2000 })).status, 201);
        assert.equal((await add({ name: "Rent", kind: "bill" })).status, 201);
        const weekdayToday = new Date(`${day}T12:00:00Z`).getUTCDay();
        const habitOn = async (name: string, schedule: object) => { const h = (await call("/api/habits", "POST", { name, schedule, targetValue: 1, difficulty: "easy" })).json().id; assert.equal((await call("/api/reminders", "POST", { kind: "habit", habitId: h, timeOfDay: "20:00" })).status, 201); return h; };
        const daily = await habitOn("Water", { kind: "daily" }); await habitOn("Swim", { kind: "weekdays", weekdays: [(weekdayToday + 1) % 7] });
        let items = await plan();
        const has = (text: string) => items.find((i) => i.text.includes(text));
        assert.deepEqual([has("Rent is due")?.dates, has("Rent is due")?.path], [[day], "/finance/bills"]);
        assert.ok(!items.some((i) => i.dates?.includes(day) && /Pay|Index SIP/.test(i.text)), "already received or invested stays quiet");
        assert.match(has("Ravi's birthday")?.text ?? "", new RegExp(`\\(${Number(day.slice(0, 4)) - 2000}\\)`));
        assert.deepEqual([has("Water")?.weekdays, has("Water")?.skip, has("Swim")?.weekdays], [undefined, undefined, [(weekdayToday + 1) % 7]]);
        assert.ok(has("Log one thing")?.skip === day, "something was logged today, so the streak is safe");
        await sql`insert into habit_logs (habit_id, date) values (${daily}, ${day})`;
        items = await plan(); assert.equal(has("Water")?.skip, day, "done today: quiet until tomorrow");
        assert.equal((await fetch(`${baseUrl}/api/reminders/plan`)).status, 401);

        // Calendar: the day's events, then everything planned for it, each with where it stands.
        const calendar = (await call("/calendar")).text.replaceAll('\\"', '"');
        const planned = (key: string) => [...calendar.matchAll(/\{[^{}]*"key":"[^{}]*\}/g)].map((m) => m[0]).find((o) => o.includes(`"key":"${key}`) && o.includes(`"date":"${day}"`)) ?? "";
        assert.match(planned(`habit:${daily}`), /"state":"done"/);
        assert.match(planned(`regular:${sip}`), /"state":"done"/); assert.match(planned("special:"), /"part":"event"/);
        assert.ok(!planned("habit:").includes("Swim"), "a habit appears only on its own days");

        assert.equal((await call(`/api/finance/bills/${sip}/pay`, "POST", { dueOn: day, amountMinor: -5 })).status, 400);
        for (const id of [salary, sip]) assert.equal((await call(`/api/finance/bills/${id}/pay`, "DELETE", { dueOn: day })).status, 200);
        assert.deepEqual([await balance(hdfc), await invested()], [1_000_000, 0], "undo leaves nothing behind");
        assert.equal((await call(`/api/finance/bills/${salary}/pay`, "DELETE", { dueOn: day })).status, 404);
        const later = await add({ kind: "salary", name: "Far", dayOfMonth: 1 }); assert.equal(later.status, 201);
        const [y, m] = day.split("-").map(Number), nextMonth = new Date(Date.UTC(y, m, Number(day.slice(8)) > 28 ? 28 : Number(day.slice(8)))).toISOString().slice(0, 10);
        assert.equal((await call(`/api/finance/bills/${salary}/pay`, "POST", { dueOn: day })).status, 201);
        if (nextMonth.slice(8) === day.slice(8)) assert.equal((await call(`/api/finance/bills/${salary}/pay`, "POST", { dueOn: nextMonth })).status, 409, "a second tap can't take next month's salary");
        assert.equal((await call(`/api/finance/bills/${salary}/pay`, "DELETE", { dueOn: day })).status, 200);
        const sipTx = (await call(`/api/finance/bills/${sip}/pay`, "POST", { dueOn: day })).json().transactionId;
        assert.equal((await call(`/api/finance/transactions/${sipTx}`, "PATCH", { amountMinor: 250_000 })).status, 200);
        assert.equal(await invested(), 250_000, "correcting the payment corrects the contribution");
        assert.equal((await call(`/api/finance/transactions/${sipTx}`, "DELETE")).status, 200);
        assert.deepEqual([await balance(hdfc), await invested(), (await sql`select count(*)::int as n from bill_payments where bill_id = ${sip}`)[0].n], [1_000_000, 0, 0], "deleting it from Money undoes all of it");
        const [theirBill] = await sql`insert into recurring_bills (user_id, account_id, name, amount_minor, cadence, day_of_month) values (${stranger}, ${foreign.id}, 'T', 1, 'monthly', 1) returning id`;
        for (const method of ["POST", "DELETE"]) assert.equal((await call(`/api/finance/bills/${theirBill.id}/pay`, method, { dueOn: monthStart })).status, 404);

        // One tally for banks and cash, the card apart, and the minimum judged on the lowest day, not just today.
        await sql`insert into transactions (user_id, account_id, date, amount_minor) values (${u.id}, ${hdfc}, ${monthStart}, -700000), (${u.id}, ${hdfc}, ${day}, 900000)`;
        const home = (await call("/")).text, seen = home.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        assert.match(seen, /14,500(?:\.00)? across 3 accounts/, "10,000 - 7,000 + 9,000 + 2,000 + 500");
        assert.match(seen, /You owe\s+₹300(?:\.00)?/);
        assert.match(seen, /Kept ₹5,000(?:\.00)? in HDFC this/);
        if (day !== monthStart) assert.match(seen, /dipped to ₹3,000(?:\.00)?, and is back at ₹12,000(?:\.00)?/);
        for (const kept of [true, true, false, true]) assert.equal((await call(`/api/finance/accounts/${hdfc}/minimum`, "PUT", { kept })).status, 200);
        assert.equal((await sql`select count(*)::int as n from minimum_checks where account_id = ${hdfc}`)[0].n, 1);
        assert.equal(JSON.parse((await call("/api/export?format=json")).text).data.minimumChecks.length, 1, "and the export has it");
        for (const id of [icici, foreign.id as string]) assert.equal((await call(`/api/finance/accounts/${id}/minimum`, "PUT", { kept: true })).status, 404, "no minimum set, or not yours");
        assert.equal((await call(`/api/finance/accounts/${hdfc}`, "PATCH", { name: "HDFC", type: "checking", openingBalanceMinor: 1_000_000 })).status, 200);
        assert.equal((await sql`select keep_minimum_minor as m from accounts where id = ${hdfc}`)[0].m, 500_000, "an edit that doesn't mention the minimum keeps it");
        const pay = (await call(`/finance/new?pay=${card}`)).text;
        assert.match(pay, /Pay card/); assert.match(pay, /value="300(?:\.00)?"/);
        assert.equal((await call("/finance/bills")).status, 200); void wallet;
      }

      // AniList: choose and import; only what was asked for leaves the device.
      {
        const list = await request("/api/media/anilist?user=someone");
        const entries = list.body?.entries as Record<string, unknown>[];
        assert.deepEqual(entries.map((e) => [e.anilistId, e.status, e.rating, e.done, e.startedOn, e.finishedOn, e.comment]), [[1, "in_progress", 8, 5, "2026-01-02", null, "good"], [3, "paused", 8, 5, "2026-01-02", null, "good"]], "duplicates merged, impossible dates dropped");
        assert.equal((await request("/api/media/anilist?user=nobody")).response.status, 502);
        assert.equal((await request("/api/media/anilist?user=%20")).response.status, 400);
        assert.equal((await request("/api/media/anilist?q=frieren")).response.status, 400, "there is no search any more");
        // Comics and novels come in as what they are, and ones from before those types existed are put right, unless you chose the type.
        const shelf = (await request("/api/media/anilist?user=reader")).body?.entries as Record<string, unknown>[];
        assert.deepEqual(shelf.filter((e) => Number(e.anilistId) > 20).map((e) => e.kind), ["manga", "manhwa", "manhua", "light_novel", "web_novel"]);
        const comics = shelf.filter((e) => [22, 23].includes(Number(e.anilistId)));
        await post("/api/media/anilist", { entries: comics });
        await sql`update media_items set kind = case when anilist_id = 22 then 'manga'::media_kind else 'book'::media_kind end where user_id = ${userId} and anilist_id in (22, 23)`;
        await post("/api/media/anilist", { entries: comics, update: true });
        assert.deepEqual((await sql`select kind from media_items where user_id = ${userId} and anilist_id in (22, 23) order by anilist_id`).map((r) => r.kind), ["manhwa", "book"]);
        await sql`delete from media_items where user_id = ${userId} and anilist_id in (22, 23)`;
        assert.deepEqual((await post("/api/media/anilist", { entries })).body, { added: 2, updated: 0, skipped: 0 });
        await sql`update media_items set comment = 'mine', done = 9 where user_id = ${userId} and anilist_id = 1`;
        assert.deepEqual((await post("/api/media/anilist", { entries })).body, { added: 0, updated: 0, skipped: 2 }, "yours is left alone");
        assert.equal((await sql`select done from media_items where user_id = ${userId} and anilist_id = 1`)[0].done, 9);
        assert.deepEqual((await post("/api/media/anilist", { entries, update: true })).body, { added: 0, updated: 2, skipped: 0 });
        assert.deepEqual({ ...(await sql`select done, comment from media_items where user_id = ${userId} and anilist_id = 1`)[0] }, { done: 5, comment: "mine" }, "progress follows, your words stay");
        await sql`update media_items set started_on = '2026-01-05', finished_on = '2026-02-01' where user_id = ${userId} and anilist_id = 3`;
        await post("/api/media/anilist", { entries: entries.map((e) => ({ ...e, startedOn: null, finishedOn: null })), update: true });
        assert.deepEqual({ ...(await sql`select started_on::text as a, finished_on::text as b from media_items where user_id = ${userId} and anilist_id = 3`)[0] }, { a: "2026-01-05", b: "2026-02-01" }, "a list with no dates doesn't erase yours");
        assert.equal((await post("/api/media/anilist", { entries: [{ ...entries[0], done: -1 }] })).response.status, 400);
        const [cover] = await sql`insert into files (user_id, kind, mime, size_bytes) values (${userId}, 'photo', 'image/jpeg', 1) returning id`;
        const [item] = await sql`update media_items set cover_file_id = ${cover.id} where user_id = ${userId} and anilist_id = 1 returning id, cover_file_id`;
        assert.equal((await post(`/api/media/${item.id}`, { done: 12, status: "completed" }, "PATCH")).response.status, 200);
        assert.match(await (await fetch(`${baseUrl}/media?status=completed`, { headers: { cookie } })).text(), /Title 1/);
        assert.equal((await request(`/media/${item.id}`)).response.status, 200);
        assert.equal((await request(`/api/media/${item.id}`, { method: "DELETE" })).response.status, 200);
        assert.equal((await sql`select count(*)::int as n from files where id = ${item.cover_file_id}`)[0].n, 0, "its cover goes too");
        assert.ok(outbound.every((o) => !/audit@|Swiggy|journal/i.test(o)) && outbound.length <= 6, "nothing else was sent");
      }

      // Voice note into that day's journal: creates it, appends to it, once, and never touches anyone else's.
      {
        const speak = async (title: string) => {
          const form = new FormData();
          form.set("file", new Blob([Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64)])], { type: "audio/webm" }), "n");
          form.set("date", "2026-08-08"); form.set("title", title); form.set("durationSeconds", "3");
          const res = await fetch(`${baseUrl}/api/voice-notes`, { method: "POST", headers: { cookie }, body: form });
          assert.equal(res.status, 201);
          return (await res.json() as { id: string }).id;
        };
        // The same upload sent twice, even at once, is stored once; its id can't reach anyone else's record.
        const sendAs = (id: string, path = "/api/voice-notes", audio = true) => {
          const form = new FormData();
          form.set("id", id); form.set("date", "2026-08-07");
          form.set("file", audio ? new Blob([Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64)])]) : new Blob([new Uint8Array(png)]), "f");
          return fetch(`${baseUrl}${path}`, { method: "POST", headers: { cookie }, body: form });
        };
        const [{ filesBefore }] = await sql`select count(*)::int as "filesBefore" from files`;
        const ev = await post("/api/events", { title: "Twice", date: "2026-08-07" });
        for (const [path, audio] of [["/api/voice-notes", true], [`/api/events/${ev.body?.id}/photos`, false]] as const) {
          const same = randomUUID();
          const replies = await Promise.all([sendAs(same, path, audio), sendAs(same, path, audio)]);
          assert.deepEqual(replies.map((r) => r.status).sort(), [200, 201], path);
        }
        const [{ filesAfter }] = await sql`select count(*)::int as "filesAfter" from files`;
        assert.equal(filesAfter - filesBefore, 2, "no duplicate or orphaned files");
        const [theirFile] = await sql`insert into files (user_id, kind, mime, size_bytes) values (${stranger}, 'audio', 'audio/webm', 1) returning id`;
        const [theirVoice] = await sql`insert into voice_notes (user_id, file_id, date) values (${stranger}, ${theirFile.id}, '2026-08-07') returning id`;
        assert.equal((await sendAs(theirVoice.id)).status, 409);

        const [v1, v2, v3] = [await speak("First thought"), await speak("Second thought"), await speak("Third thought")];
        const toJournal = (id: string) => request(`/api/voice-notes/${id}/journal`, { method: "POST" });
        const made = await toJournal(v1);
        assert.equal(made.response.status, 201);
        assert.equal((await toJournal(v1)).response.status, 409, "only once");
        const both2 = await Promise.all([toJournal(v2), toJournal(v3)]);
        assert.deepEqual(both2.map((r) => [r.response.status, r.body?.noteId]), [[201, made.body?.noteId], [201, made.body?.noteId]], "one entry per day");
        const entries = await sql`select body_md from notes where user_id = ${userId} and kind = 'journal' and date = '2026-08-08'`;
        assert.equal(entries.length, 1);
        for (const t of ["First", "Second", "Third"]) assert.match(entries[0].body_md, new RegExp(`${t} thought`), "simultaneous adds must not lose text");
        assert.equal((await toJournal(randomUUID())).response.status, 404);
        assert.equal((await toJournal("nope")).response.status, 404);
        assert.equal((await toJournal(await speak(""))).response.status, 400, "nothing written yet: don't spend the one add");

        // Deleting the entry frees the day, for the voice note and for writing by hand, and old text stays deleted.
        const oldEntry = made.body?.noteId as string;
        assert.equal((await request(`/api/notes/${oldEntry}`, { method: "DELETE" })).response.status, 200);
        assert.equal((await sql`select 1 from notes where id = ${oldEntry}`).length, 0, "deleted means gone");
        const [notMine] = await sql`insert into notes (user_id, title, body_md, kind) values (${stranger}, 'Theirs', 'x', 'note') returning id`;
        await request(`/api/notes/${notMine.id}`, { method: "DELETE" });
        assert.equal((await sql`select 1 from notes where id = ${notMine.id}`).length, 1, "only its owner can delete it");
        const anew = await toJournal(v1);
        assert.equal(anew.response.status, 201);
        assert.notEqual(anew.body?.noteId, oldEntry);
        const live = await sql`select body_md from notes where user_id = ${userId} and kind = 'journal' and date = '2026-08-08' and not archived`;
        assert.equal(live.length, 1);
        assert.doesNotMatch(live[0].body_md, /Second thought/, "deleted text must not come back");
        const byHand = (date: string) => post("/api/notes", { title: "By hand", bodyMd: "x", kind: "journal", date });
        const written = await byHand("2026-08-09");
        assert.equal(written.response.status, 201);
        assert.equal((await byHand("2026-08-09")).response.status, 409, "still one live entry per day");
        const move = await post(`/api/notes/${written.body?.id}`, { title: "By hand", bodyMd: "x", kind: "journal", date: "2026-08-08" }, "PATCH");
        assert.equal(move.response.status, 409, "moving onto a taken day is refused, not a crash");
      }

      // Imported rows inherit the category last used for the same payee, by sign, and only from your own live categories.
      {
        const account = accountIds[1];
        const cats = await sql`insert into categories (user_id, name, kind, archived) values
          (${userId}, 'Old cafe', 'expense', false), (${userId}, 'Cafe', 'expense', false), (${userId}, 'Refund', 'income', false),
          (${userId}, 'Gone', 'expense', true), (${stranger}, 'Spy', 'expense', false) returning id, name`;
        const catId = (name: string) => cats.find((c) => c.name === name)!.id as string;
        await sql`insert into transactions (user_id, account_id, date, amount_minor, payee, category_id) values
          (${userId}, ${account}, '2026-01-01', -100, 'Blue Tokai', ${catId("Old cafe")}),
          (${userId}, ${account}, '2026-02-01', -100, 'blue tokai ', ${catId("Cafe")}),
          (${userId}, ${account}, '2026-01-15', 100, 'Blue Tokai', ${catId("Refund")}),
          (${userId}, ${account}, '2026-02-01', -100, 'Closed Shop', ${catId("Gone")}),
          (${stranger}, ${foreign.id}, '2026-02-01', -100, 'Private Shop', ${catId("Spy")})`;
        const rows = [
          { date: "2026-03-01", amountMinor: -500, payee: "BLUE TOKAI" }, { date: "2026-03-02", amountMinor: 500, payee: "Blue Tokai" },
          { date: "2026-03-03", amountMinor: -500, payee: "Closed Shop" }, { date: "2026-03-04", amountMinor: -500, payee: "Private Shop" },
          { date: "2026-03-05", amountMinor: -500, payee: "" },
        ];
        const send = () => post("/api/finance/import", { accountId: account, filename: "payee.csv", rows });
        const done = await send();
        assert.deepEqual([done.body?.imported, done.body?.categorised], [5, 2]);
        const got = await sql`select category_id from transactions where account_id = ${account} and source = 'csv' and date between '2026-03-01' and '2026-03-05' order by date`;
        assert.deepEqual(got.map((r) => r.category_id), [catId("Cafe"), catId("Refund"), null, null, null]);
        const repeat = await send();
        assert.deepEqual([repeat.body?.imported, repeat.body?.categorised], [0, 0], "categories are not part of the duplicate check");
      }

      // Stats and Calendar: a failing source marks its own section unavailable and leaves the rest standing.
      {
        const textOf = async (path: string) => {
          const res = await fetch(`${baseUrl}${path}`, { headers: { cookie } });
          assert.equal(res.status, 200, path);
          return (await res.text()).replace(/<!-- -->/g, "");
        };
        const failed = (name: string) => new RegExp(`${name} couldn(&#x27;|&apos;|')t load`);
        for (const [table, path, broken, alive] of [
          ["food_entries", "/stats", "Food", "Workouts"],
          ["workout_sets", "/stats", "Workouts", "Food"],
          ["special_days", "/calendar", "Birthdays and anniversaries", "Coming up"],
        ] as const) {
          assert.doesNotMatch(await textOf(path), failed(broken), `${path} is healthy first`);
          await sql.unsafe(`alter table ${table} rename to ${table}_broken`);
          try {
            const html = await textOf(path);
            assert.match(html, failed(broken), `${path}: ${broken}`);
            assert.doesNotMatch(html, failed(alive), `${path}: ${alive} must survive`);
          } finally {
            await sql.unsafe(`alter table ${table}_broken rename to ${table}`);
          }
        }
      }

      // Render sweep: every static page, as the populated user and as a brand-new user with no data.
      {
        const pages = (readdirSync("src/app/(app)", { recursive: true }) as string[])
          .filter((f) => f.endsWith("page.tsx") && !f.includes("["))
          .map((f) => "/" + f.replace(/\/?page\.tsx$/, ""));
        assert.ok(pages.length > 40, `found ${pages.length} pages`);
        const [fresh] = await sql`insert into users (email, password_hash) values ('fresh@example.test', 'x') returning id`;
        const freshCookie = `lt_session=${await new SignJWT({ userId: fresh.id })
          .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h")
          .sign(new TextEncoder().encode(sessionSecret))}`;
        const bad: string[] = [];
        for (const [label, c] of [["populated", cookie], ["empty", freshCookie]] as const) {
          for (const page of pages) {
            const res = await fetch(`${baseUrl}${page}`, { headers: { cookie: c }, redirect: "manual" });
            const html = res.status === 200 ? await res.text() : "";
            if (res.status !== 200) bad.push(`${label} ${page} -> ${res.status}`);
            else if (/Your data is not lost|Something went wrong/i.test(html)) bad.push(`${label} ${page} -> section error rendered`);
          }
        }
        assert.deepEqual(bad, [], `pages that failed:\n${bad.join("\n")}`);
        // Parameterised pages must 404 cleanly, not 500, for ids that don't exist.
        for (const page of ["/fitness/", "/food/foods/", "/notes/", "/habits/", "/tasks/", "/calendar/"]) {
          const res = await fetch(`${baseUrl}${page}${randomUUID()}`, { headers: { cookie }, redirect: "manual" });
          assert.ok(res.status === 404, `${page}<missing> -> ${res.status}`);
        }
      }

      // Portable backup: everything this suite created survives laptop → phone → laptop with identical contents.
      {
        const { PGlite } = await import("@electric-sql/pglite");
        const dir = mkdtempSync(join(tmpdir(), "atlas-backup-"));
        const liteDb = async () => {
          const lite = await PGlite.create();
          const query = async (text: string, params?: unknown[]) =>
            (params ? (await lite.query(text, params)).rows : (await lite.exec(text)).at(-1)?.rows ?? []) as Record<string, unknown>[];
          return { query, close: () => lite.close() };
        };
        const source = async (text: string, params: unknown[] = []) => [...await sql.unsafe(text, params as never[])] as Record<string, unknown>[];
        const file = join(dir, "a.atlas");
        const info = await writeBackup(source, file, { device: "test" });
        assert.ok(info.tables.file_blobs.rows > 0 && info.tables.transactions.rows > 0, "covers uploads as well as records");
        assert.ok(!existsSync(`${file}.partial`));

        const phone = await liteDb();
        await restoreBackup(phone.query, file, "src/db/migrations");
        assert.deepEqual(await digests(phone.query), info.tables, "identical on the phone's database");
        assert.equal((await phone.query("select count(*)::int as n from notes where search_vector @@ plainto_tsquery('english', 'thought')"))[0].n,
          (await source("select count(*)::int as n from notes where search_vector @@ plainto_tsquery('english', 'thought')"))[0].n, "search is rebuilt");
        await assert.rejects(phone.query("insert into goal_links (goal_id, source_type, source_id, aggregation) values (gen_random_uuid(), 'habit', gen_random_uuid(), 'count')"), "foreign keys are enforced again");
        await assert.rejects(restoreBackup(phone.query, file, "src/db/migrations"), /not empty/, "never loads over existing data");
        const back = join(dir, "b.atlas");
        await writeBackup(phone.query, back);
        await phone.close();
        if (!usePglite) {
          // Postgres 19 → 17, the direction an ordinary dump may not survive.
          const name = `${databaseName}_back`;
          await admin.unsafe(`CREATE DATABASE "${name}"`);
          const url = new URL(isolatedDatabaseUrl); url.pathname = `/${name}`;
          const laptop = postgres(url.toString(), { max: 1, onnotice: () => {} });
          try {
            const query = async (text: string, params: unknown[] = []) => [...await laptop.unsafe(text, params as never[])] as Record<string, unknown>[];
            await restoreBackup(query, back, "src/db/migrations");
            assert.deepEqual(await digests(query), info.tables, "identical back on the laptop");
          } finally {
            await laptop.end();
            await admin.unsafe(`DROP DATABASE IF EXISTS "${name}"`);
          }
        }

        // Bad files are refused and leave no data behind.
        const raw = readFileSync(file);
        const text = gunzipSync(raw).toString("utf8").trimEnd().split("\n");
        const row = text.findIndex((l) => l.startsWith("[") && l.includes("Blue Tokai"));
        assert.ok(row > 0);
        const altered = [...text]; altered[row] = altered[row].replace("Blue Tokai", "Red Tokai");
        const newer = [...text]; newer[0] = JSON.stringify({ ...JSON.parse(text[0]), migrations: 9_999 });
        const pack = (l: string[]) => gzipSync(l.join("\n"));
        const target = await liteDb();
        for (const [why, bytes, message] of [
          ["cut short", raw.subarray(0, raw.length - 2_000), /damaged|incomplete/],
          ["end missing", pack(text.slice(0, -1)), /incomplete/],
          ["from a newer Atlas", pack(newer), /newer Atlas/],
          ["not a backup", pack(['{"hello":1}']), /isn't an Atlas backup/],
          ["not even gzip", Buffer.from("hello"), /damaged/],
          ["one value changed", pack(altered), /does not match the backup/],
        ] as const) {
          const bad = join(dir, "bad.atlas");
          writeFileSync(bad, bytes);
          await target.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public");
          await assert.rejects(restoreBackup(target.query, bad, "src/db/migrations"), message, why);
        }
        await target.close();

        // A backup from an older Atlas is loaded in its own shape, then upgraded.
        const old = await liteDb();
        await migrateTo(old.query, "src/db/migrations", 26);
        const [oldUser] = await old.query("insert into users (email, password_hash) values ('old@example.test', 'x') returning id") as { id: string }[];
        await old.query("with d as (insert into decisions (user_id, question, choice, context, assumptions, decided_on) values ($1, 'Which bank?', 'HDFC', 'Two offers', 'Fees stay low', '2026-01-02') returning id) insert into decision_reviews (decision_id, reviewed_on, outcome, what_happened) select id, '2026-02-02', (enum_range(null::decision_review_outcome))[1], 'It went fine' from d", [oldUser.id]);
        for (const [title, progress] of [["Counted", "ep 12/24"], ["Worded", "halfway"]]) await old.query("insert into media_items (user_id, title, kind, status, progress) values ($1, $2, 'anime', 'in_progress', $3)", [oldUser.id, title, progress]);
        for (const [day, series] of [["2026-01-01", "Face"], ["2026-01-02", null], ["2026-01-03", "face"]]) await old.query("with f as (insert into files (user_id, kind, mime, size_bytes) values ($1, 'photo', 'image/png', 1) returning id) insert into daily_photos (user_id, file_id, date, series, caption) select $1, id, $2, $3, 'kept' from f", [oldUser.id, day, series]);
        const oldFile = join(dir, "old.atlas");
        await writeBackup(old.query, oldFile);
        await old.close();
        const upgraded = await liteDb();
        await restoreBackup(upgraded.query, oldFile, "src/db/migrations");
        assert.equal((await upgraded.query("select count(*)::int as n from users"))[0].n, 1);
        assert.equal((await upgraded.query("select count(*)::int as n from information_schema.columns where column_name = 'promoted_note_id'"))[0].n, 1, "then upgraded");
        const [carried] = await upgraded.query("select n.title, n.body_md, n.date::text as date, n.id = d.id as same from notes n join decisions d on d.id = n.id") as { title: string; body_md: string; date: string; same: boolean }[];
        assert.deepEqual([carried.title, carried.date, carried.same], ["Which bank?", "2026-01-02", true]);
        for (const part of ["HDFC", "Two offers", "Fees stay low", "It went fine"]) assert.ok(carried.body_md.includes(part), `the note keeps: ${part}`);
        assert.deepEqual((await upgraded.query("select title, done, total, progress from media_items order by title")).map((r: object) => ({ ...r })), [{ title: "Counted", done: 12, total: 24, progress: "ep 12/24" }, { title: "Worded", done: 0, total: null, progress: "halfway" }]);
        assert.deepEqual((await upgraded.query("select date::text as date, series, candid, caption from daily_photos order by date")).map((r: object) => ({ ...r })), [["2026-01-01", "Face"], ["2026-01-02", null], ["2026-01-03", "face"]].map(([date, series]) => ({ date, series, candid: false, caption: "kept" })), "every photo from before sets is still there");
        await upgraded.close();

        // A backup that fails part-way must not replace or damage the last good one.
        const good = readFileSync(file);
        let calls = 0;
        await assert.rejects(writeBackup((t: string, p?: unknown[]) => { if (++calls > 60) throw new Error("disk pulled"); return source(t, p); }, file), /disk pulled/);
        assert.ok(readFileSync(file).equals(good) && !existsSync(`${file}.partial`), "the previous backup is untouched");
        rmSync(dir, { recursive: true, force: true });
      }

      console.log("Isolated integration smoke test passed.");
    } finally {
      await sql.end();
    }
  } finally {
    await stopServer();
    if (databaseCreated) {
      await admin.unsafe(
        `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${databaseName}'`,
      );
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}"`);
    }
    await stopPglite?.();
    if (bundle) rmSync(bundle, { recursive: true, force: true });
    await admin.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});

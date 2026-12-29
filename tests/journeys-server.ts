import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 43217;

/** The real phone build in a temporary folder, with a stand-in AniList so nothing leaves this computer. */
export default async function start() {
  const root = mkdtempSync(join(tmpdir(), "atlas-e2e-")), app = join(root, "app"), data = join(root, "data");
  execFileSync(process.execPath, ["android/server/build.mjs", app], { stdio: "ignore" });

  const cover = readFileSync("public/icon-192.png");
  const anilist = createServer((req, res) => {
    if (req.method === "GET") { res.end(cover); return; }
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      const { variables: v } = JSON.parse(raw), at = `http://127.0.0.1:${(anilist.address() as AddressInfo).port}/cover.png`;
      const media = (id: number, name: string) => ({ id, type: "ANIME", format: "TV", title: { romaji: name, english: null }, episodes: 12, chapters: null, startDate: { year: 2023 }, coverImage: { medium: at } });
      const entry = (id: number, name: string, status: string) => ({ status, score: 8, progress: 3, startedAt: null, completedAt: null, notes: null, media: media(id, name) });
      res.end(JSON.stringify({ data: v.s ? { Page: { media: [media(1, "Star Voyage"), media(2, "Star Voyage II")] } } : v.i ? { Page: { media: v.i.map((id: number) => media(id, `T${id}`)) } }
        : { MediaListCollection: { lists: v.t === "ANIME" ? [{ entries: [entry(11, "Quiet Harbour", "CURRENT"), entry(12, "Paper Moon", "CURRENT")] }, { entries: [entry(13, "Old Favourite", "COMPLETED")] }] : [] } } }));
    });
  });
  await new Promise<void>((done) => anilist.listen(0, "127.0.0.1", done));

  const key = randomBytes(32).toString("hex");
  const child = spawn(process.execPath, [join(app, "main.mjs"), data], {
    env: { ...process.env, ATLAS_KEY: key, ATLAS_PORT: String(PORT), TZ: "Asia/Kolkata", ANILIST_URL: `http://127.0.0.1:${(anilist.address() as AddressInfo).port}/` },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (log += d));
  for (let i = 0; !existsSync(join(data, "ready")); i++) {
    if (child.exitCode !== null || i > 600) throw new Error(`The phone server did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  // What the Android shell does at launch: hand the window this launch's key, then sign in.
  const signedIn = await fetch(`http://127.0.0.1:${PORT}/__start`, { redirect: "manual", headers: { cookie: `atlas_key=${key}` } });
  const session = /lt_session=([^;]+)/.exec(signedIn.headers.get("set-cookie") ?? "")![1];
  const cookie = (name: string, value: string) => ({ name, value, domain: "127.0.0.1", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Lax" as const });
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/phone.json", JSON.stringify({ cookies: [cookie("atlas_key", key), cookie("lt_session", session)], // Full-screen moments are off, or one could land on any test. The one about them turns them on.
    origins: [{ origin: `http://127.0.0.1:${PORT}`, localStorage: [{ name: "atlas:moments:off", value: "1" }] }] }));
  return () => {
    child.kill("SIGKILL");
    anilist.close();
    if (/\bError\b/.test(log)) writeFileSync("test-results/server.log", log);
    rmSync(root, { recursive: true, force: true });
  };
}

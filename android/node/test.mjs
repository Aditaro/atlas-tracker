/**
 * Does this Node have everything Atlas needs? node test.mjs <writable dir>
 * Prints one line per check and ends with "ALL OK" or "FAILED: names". Works anywhere Node does: on the phone,
 * put it in place of main.mjs in a test build and read the system log (tag atlas-node).
 * The outgoing check sends one plain request to github.com; ATLAS_OFFLINE=1 leaves it out.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { closeSync, fsyncSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import module, { createRequire } from "node:module";
import net from "node:net";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import zlib from "node:zlib";

const dir = mkdtempSync(join(process.argv[2] ?? process.env.TMPDIR ?? "/tmp", "node-test-"));
const require = createRequire(import.meta.url);
const failed = [];
async function check(name, run) {
  const from = performance.now();
  try {
    const note = await run();
    console.log(`ok   ${name}${note ? `: ${note}` : ""} (${Math.round(performance.now() - from)} ms)`);
  } catch (error) { failed.push(name); console.log(`FAIL ${name}: ${error.stack ?? error}`); }
}
const listen = (server, ...where) => new Promise((done, bad) => server.once("error", bad).listen(...where, () => done(server.address())));
const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ");

// A made-up certificate for localhost, used by nothing but this file.
const key = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgUqjSiELYshkKXTTa
hKtS+d4ANUjb8erc4Yy0FCPEpnuhRANCAAQeCSRk+bVvNA+y+9Yyj0T+xLnN8mpd
Qz5VZn+VL6aMDAf8gXoNPiNUXycCLwJnJMENB4Q6XN72CPgBMqQB8vCs
-----END PRIVATE KEY-----`;
const cert = `-----BEGIN CERTIFICATE-----
MIIBnDCCAUGgAwIBAgIUa4yxBNv4IyTE6rf/Rgu4Ipr0gRcwCgYIKoZIzj0EAwIw
FDESMBAGA1UEAwwJbG9jYWxob3N0MCAXDTI2MTIyODEyNTUyMVoYDzIxMjYxMjA0
MTI1NTIxWjAUMRIwEAYDVQQDDAlsb2NhbGhvc3QwWTATBgcqhkjOPQIBBggqhkjO
PQMBBwNCAAQeCSRk+bVvNA+y+9Yyj0T+xLnN8mpdQz5VZn+VL6aMDAf8gXoNPiNU
XycCLwJnJMENB4Q6XN72CPgBMqQB8vCso28wbTAdBgNVHQ4EFgQU0l/7uWWz0s3l
vBNUDcLncpb2YUMwHwYDVR0jBBgwFoAU0l/7uWWz0s3lvBNUDcLncpb2YUMwDwYD
VR0TAQH/BAUwAwEB/zAaBgNVHREEEzARgglsb2NhbGhvc3SHBH8AAAEwCgYIKoZI
zj0EAwIDSQAwRgIhAKfm8k8ytbw2plzt4XsiBiVBkJoJHAUGTmfzpMnO+oEiAiEA
sajsMRMqIf6V3nShDsAk0nYNC9yhCg762QcoHnB3/o4=
-----END CERTIFICATE-----`;

console.log(`${process.version} ${process.platform} ${process.arch}, ICU ${process.versions.icu}, tz ${process.versions.tz}, OpenSSL ${process.versions.openssl}`);

await check("numbers and money", () => {
  assert.equal(new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(1234567.5), "₹12,34,567.50");
  assert.equal(new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(-123456), "-₹1,23,456");
  assert.equal((1234567.89).toLocaleString("en-IN", { maximumFractionDigits: 1 }), "12,34,567.9");
  assert.equal(new Intl.NumberFormat("en-IN", { notation: "compact" }).format(12_500_000), "1.3Cr");
  assert.equal(new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(1234.5), "$1,234.50");
  assert.equal(new Intl.NumberFormat("en-IN", { style: "currency", currency: "EUR" }).format(9.99), "€9.99");
  assert.equal(new Intl.NumberFormat("en-IN", { style: "unit", unit: "kilometer" }).format(5), "5 km");
  assert.equal(new Intl.NumberFormat("en-IN", { style: "percent" }).format(0.42), "42%");
});
await check("dates", () => {
  const at = new Date("2026-03-08T20:30:00Z"), zone = "Asia/Kolkata";
  assert.equal(at.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: zone }), "9 Mar");
  assert.match(at.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zone }), /^Monday,? 9 March 2026$/); // the comma comes and goes with the ICU version
  assert.equal(plain(at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: zone })), "2:00 am");
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at), "2026-03-09");
  assert.equal(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at), "02:00");
  assert.equal(new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(at), "Mon");
  assert.equal(new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-1, "day"), "yesterday");
  assert.equal(new Intl.PluralRules("en", { type: "ordinal" }).select(2), "two");
  assert.equal(new Intl.ListFormat("en-IN").format(["a", "b", "c"]), "a, b and c");
  for (const locale of ["en-IN", "en-GB", "en-CA", "en-US"]) assert.equal(Intl.DateTimeFormat(locale).resolvedOptions().locale, locale);
});
await check("time zones", () => {
  const offset = (zone, when) => new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(new Date(when)).find((p) => p.type === "timeZoneName").value;
  assert.equal(offset("Asia/Kolkata", "2026-01-01"), "GMT+05:30");
  assert.equal(offset("Asia/Kathmandu", "2026-01-01"), "GMT+05:45");
  assert.equal(offset("America/New_York", "2026-01-01"), "GMT-05:00");
  assert.equal(offset("America/New_York", "2026-07-01"), "GMT-04:00");
  assert.equal(offset("Australia/Lord_Howe", "2026-01-01"), "GMT+11:00");
  assert.equal(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", timeZoneName: "long" }).formatToParts(0).find((p) => p.type === "timeZoneName").value, "India Standard Time");
  const zones = Intl.supportedValuesOf("timeZone");
  assert.ok(zones.length > 400, `only ${zones.length}`);
  for (const zone of zones) assert.match(offset(zone, "2026-07-01"), /^GMT/);
  const at = new Date("2026-07-01T00:00:00Z"), own = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replace("Calcutta", "Kolkata");
  if (process.platform === "android") {
    // On a phone the zone comes from Android's settings, whatever TZ says. (Outside a phone there are no settings: Etc/Unknown.)
    if (own() !== "Etc/Unknown") assert.equal(String(at.getHours()), at.toLocaleTimeString("en-GB", { timeZone: own(), hour: "numeric" }).replace(/^0/, ""));
    return `${zones.length} zones, this phone is in ${own()}, TZ is ${process.env.TZ}`;
  }
  const before = process.env.TZ;
  for (const [zone, hour] of [["Asia/Kolkata", 5], ["America/New_York", 20], ["Asia/Tokyo", 9], ["UTC", 0]]) {
    process.env.TZ = zone;
    assert.equal(at.getHours(), hour, zone);
    assert.equal(own(), zone);
  }
  if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  return `${zones.length} zones`;
});
await check("text", () => {
  assert.equal("e\u0301".normalize("NFC"), "\u00e9");
  assert.equal("\u00e9".normalize("NFD"), "e\u0301");
  assert.equal("ﬁ①".normalize("NFKC"), "fi1");
  assert.deepEqual(["b", "É", "a", "e", "Z"].sort((a, b) => a.localeCompare(b)), ["a", "b", "e", "É", "Z"]);
  assert.equal("a10".localeCompare("a9", undefined, { numeric: true }), 1);
  assert.equal("Résumé".localeCompare("resume", "en", { sensitivity: "base" }), 0);
  assert.equal("ıi".toLocaleUpperCase("tr"), "Iİ");
  assert.ok(/^\p{Script=Devanagari}+$/u.test("नमस्ते"));
  assert.equal(new URL("https://bücher.example/").hostname, "xn--bcher-kva.example");
});
await check("page encodings (link previews)", () => {
  const cases = { "utf-8": ["c3a9", "é"], "iso-8859-1": ["e9", "é"], "windows-1252": ["8093e9", "€“é"], "utf-16le": ["e900", "é"], "windows-1251": ["cff0e8", "При"], "shift_jis": ["93fa967b", "日本"], "euc-jp": ["c6fccbdc", "日本"], "gb18030": ["d6d0", "中"], gbk: ["d6d0", "中"], big5: ["a4a4", "中"], "euc-kr": ["c7d1", "한"], "koi8-r": ["f0", "П"], "iso-8859-2": ["b1", "ą"] };
  const missing = Object.entries(cases).filter(([label, [hex, text]]) => { try { return new TextDecoder(label).decode(Buffer.from(hex, "hex")) !== text; } catch { return true; } }).map(([label]) => label);
  assert.ok(!missing.includes("utf-8") && !missing.includes("iso-8859-1"), missing.join());
  return missing.length ? `falls back to UTF-8 for ${missing.join(", ")}` : "all read";
});
await check("web crypto", async () => {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode("key"), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const data = new TextEncoder().encode("The quick brown fox jumps over the lazy dog");
  const signed = await crypto.subtle.sign("HMAC", secret, data);
  assert.equal(Buffer.from(signed).toString("hex"), "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
  assert.ok(await crypto.subtle.verify("HMAC", secret, signed, data));
  assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256", new Uint8Array())).toString("hex").slice(0, 8), "e3b0c442");
});
await check("node crypto", async () => {
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const sealed = Buffer.concat([c.update("secret"), c.final()]), d = crypto.createDecipheriv("aes-256-gcm", k, iv).setAuthTag(c.getAuthTag());
  assert.equal(d.update(sealed, undefined, "utf8") + d.final("utf8"), "secret");
  assert.equal(crypto.createHash("sha1").update("abc").digest("hex"), "a9993e364706816aba3e25717850c26c9cd0d89d");
  assert.equal(crypto.createHash("md5").update("abc").digest("hex"), "900150983cd24fb0d6963f7d28e17f72");
  assert.equal((await promisify(crypto.scrypt)("password", "salt", 32)).length, 32);
  const pair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  assert.ok(crypto.verify("sha256", Buffer.from("x"), pair.publicKey, crypto.sign("sha256", Buffer.from("x"), pair.privateKey)));
  assert.ok(crypto.timingSafeEqual(k, Buffer.from(k)));
  assert.match(crypto.randomUUID(), /^[0-9a-f-]{36}$/);
});
await check("files", async () => {
  const file = join(dir, "a.txt");
  writeFileSync(file, "hello", { mode: 0o600, flush: true });
  const fd = openSync(dir, "r"); fsyncSync(fd); closeSync(fd);
  assert.equal(readFileSync(file, "utf8"), "hello");
});
await check("compression", async () => {
  const text = Buffer.from("Atlas ".repeat(20_000));
  for (const [pack, open] of [["gzip", "gunzip"], ["deflateRaw", "inflateRaw"], ["brotliCompress", "brotliDecompress"], ["zstdCompress", "zstdDecompress"]]) {
    const packed = await promisify(zlib[pack])(text);
    assert.ok(packed.length < 2_000 && (await promisify(zlib[open])(packed)).equals(text), pack);
  }
  const parts = [];
  await pipeline(Readable.from([text]), zlib.createGzip(), zlib.createGunzip(), async (out) => { for await (const p of out) parts.push(p); });
  assert.ok(Buffer.concat(parts).equals(text));
  const web = new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")).pipeThrough(new DecompressionStream("gzip")));
  assert.equal((await web.arrayBuffer()).byteLength, text.length);
});
await check("WebAssembly, compiled", async () => {
  // (func (export "sum") (param i32) (result i32)): adds n + (n - 1) + ... + 1 in a loop
  const bytes = Buffer.from("0061736d0100000001060160017f017f030201000707010373756d00000a1b011901017f0340200120006a21012000417f6a22000d000b20010b", "hex");
  const { instance } = await WebAssembly.instantiate(bytes);
  assert.equal(instance.exports.sum(100), 5050);
  const from = performance.now();
  instance.exports.sum(20_000_000);
  const ms = Math.round(performance.now() - from);
  assert.ok(ms < 20_000, `${ms} ms: not compiled`);
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 2_000 });
  memory.grow(1_000);
  return `20 million turns in ${ms} ms`;
});
await check("compile cache", () => {
  const cache = join(dir, "compiled"), file = join(dir, "big.cjs");
  writeFileSync(file, `module.exports = [${Array.from({ length: 2_000 }, (_, i) => `function f${i}(a) { return a + ${i}; }`)}].reduce((n, f) => f(n), 0);`);
  const { status, directory } = module.enableCompileCache(cache);
  assert.ok(status === module.constants.compileCacheStatus.ENABLED || status === module.constants.compileCacheStatus.ALREADY_ENABLED, `status ${status}`);
  assert.equal(require(file), 1_999_000);
  module.flushCompileCache();
  const files = readdirSync(directory, { recursive: true });
  assert.ok(files.length > 1, "nothing was written");
  return `${files.length} files`;
});
await check("worker thread", async () => {
  const { Worker } = await import("node:worker_threads");
  const worker = new Worker(`const { parentPort, workerData } = require("node:worker_threads"); parentPort.postMessage([workerData * 2, new Date(0).toLocaleDateString("en-IN", { timeZone: "UTC" })]);`, { eval: true, workerData: 21 });
  assert.deepEqual(await new Promise((done, bad) => worker.once("message", done).once("error", bad)), [42, "1/1/1970"]);
  await worker.terminate();
});
await check("Unix socket", async () => {
  // Socket paths are short (108 characters), so go through the folder.
  const back = process.cwd();
  process.chdir(dir);
  const server = net.createServer((s) => s.pipe(s));
  try {
    await listen(server, "s.sock");
    const s = net.connect("s.sock");
    s.write("ping");
    assert.equal(String(await new Promise((done, bad) => s.once("data", done).once("error", bad))), "ping");
    s.destroy();
  } finally { server.close(); process.chdir(back); }
});
await check("http server and fetch", async () => {
  const server = http.createServer((req, res) => { let n = 0; req.on("data", (d) => (n += d.length)).on("end", () => res.setHeader("content-type", "application/json").end(JSON.stringify({ n, url: req.url }))); });
  const { port } = await listen(server, 0, "127.0.0.1");
  assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/a?b=1`, { method: "POST", body: "x".repeat(100_000) })).json(), { n: 100_000, url: "/a?b=1" });
  const form = new FormData(); form.set("file", new Blob(["hi"]), "a.txt");
  assert.ok((await (await fetch(`http://127.0.0.1:${port}/`, { method: "POST", body: form })).json()).n > 100);
  server.closeAllConnections(); server.close();
});
await check("https, both ends here", async () => {
  const https = await import("node:https");
  const server = https.createServer({ key, cert }, (req, res) => res.end(req.socket.getProtocol()));
  const { port } = await listen(server, 0, "127.0.0.1");
  const get = (options) => new Promise((done, bad) => https.get({ host: "127.0.0.1", port, agent: false, ...options }, (res) => { let s = ""; res.on("data", (d) => (s += d)).on("end", () => done(s)); }).on("error", bad));
  assert.equal(await get({ ca: cert }), "TLSv1.3");
  assert.equal(await get({ ca: cert, maxVersion: "TLSv1.2" }), "TLSv1.2");
  await assert.rejects(get({}), /self-signed/); // a certificate nobody vouches for is refused
  server.close();
  assert.ok((await import("node:tls")).rootCertificates.length > 100);
});
await check("https to the outside", async () => {
  if (process.env.ATLAS_OFFLINE) return "left out";
  const res = await fetch("https://github.com/robots.txt", { signal: AbortSignal.timeout(60_000) });
  assert.equal(res.status, 200);
  return `${(await res.text()).length} characters`;
});
await check("what Next loads", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks"), store = new AsyncLocalStorage();
  assert.equal(await store.run(7, async () => { await null; return store.getStore(); }), 7);
  assert.equal(require("node:inspector").url(), undefined);
  for (const name of ["vm", "v8", "os", "dns", "perf_hooks", "http2", "string_decoder", "child_process", "diagnostics_channel", "stream/web", "timers/promises", "readline", "tty", "util/types", "async_hooks"]) require(`node:${name}`);
  assert.equal(require("node:vm").runInNewContext("a + 1", { a: 1 }), 2);
  assert.ok(require("node:v8").getHeapStatistics().heap_size_limit > 1e8);
  assert.deepEqual(structuredClone(new Map([[1, new Date(0)]])), new Map([[1, new Date(0)]]));
});
await check("compiled JavaScript", () => {
  const from = performance.now();
  let a = 0;
  for (let i = 0; i < 2e7; i++) a = (a + i * 3) | 0;
  return `${Math.round(performance.now() - from)} ms for 20 million turns`;
});

rmSync(dir, { recursive: true, force: true });
console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "ALL OK");
process.exitCode = failed.length ? 1 : 0;

import { createServer, type IncomingMessage, type RequestListener, type RequestOptions, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A pretend internet. Names come from `dns`, and every connection ends at one local server, after the
 * real lookup has had its say, so what is tested is the real request code: only the last hop is swapped.
 */
const net = vi.hoisted(() => ({
  dns: {} as Record<string, string[][]>, port: 0,
  asked: [] as string[], connected: [] as string[], sent: [] as { url: string; headers: Record<string, string> }[],
}));
vi.mock("server-only", () => ({}));
vi.mock("node:dns", () => ({
  lookup: (host: string, _: object, done: (e: Error | null, found?: object[]) => void) => {
    net.asked.push(host);
    const answers = net.dns[host], now = answers && answers.length > 1 ? answers.shift() : answers?.[0]; // each lookup may answer differently
    setTimeout(() => (now ? done(null, now.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }))) : done(new Error("ENOTFOUND"))), 0);
  },
}));
const rerouted = vi.hoisted(() => (real: typeof import("node:http")) => (to: URL, options: RequestOptions, reply: (r: IncomingMessage) => void) => {
  net.sent.push({ url: to.href, headers: options.headers as Record<string, string> });
  const local = new URL(to);
  local.protocol = "http:"; local.port = String(net.port);
  const lookup = (host: string, o: object, done: (...a: unknown[]) => void) =>
    options.lookup!(host, { ...o, all: true }, (error, found) => {
      if (error) return done(error);
      net.connected.push(...(found as { address: string }[]).map((f) => f.address));
      done(null, [{ address: "127.0.0.1", family: 4 }]);
    });
  return real.request(local, { ...options, lookup: lookup as RequestOptions["lookup"], headers: { ...options.headers, host: to.host } }, reply);
});
vi.mock("node:http", async (load) => { const real = await load<typeof import("node:http")>(); return { ...real, request: rerouted(real) }; });
vi.mock("node:https", async () => ({ request: rerouted(await vi.importActual<typeof import("node:http")>("node:http")) }));

import { isPublicAddress, linkPreview, readHtml } from "./link-preview";

const png = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.alloc(100)]);
const PUBLIC = "93.184.215.14";
let site: RequestListener, server: Server;
beforeAll(async () => {
  server = createServer((req, res) => site(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  net.port = (server.address() as AddressInfo).port;
});
afterAll(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => {
  net.dns = { "shop.test": [[PUBLIC]], "img.test": [["2606:2800:21f:cb07::1"]] };
  net.asked = []; net.connected = []; net.sent = [];
  vi.restoreAllMocks();
});
const html = (body: string | Buffer, headers = {}): RequestListener => (_, res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...headers }); res.end(body); };
const nothing = { title: null, picture: null };

describe("which addresses Atlas may visit", () => {
  it("allows public ones", () => {
    for (const ip of ["8.8.8.8", PUBLIC, "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "64:ff9b::808:808"]) expect(isPublicAddress(ip), ip).toBe(true);
  });
  it("refuses everything else", () => {
    for (const ip of [
      "0.0.0.0", "0.1.2.3", "10.1.2.3", "100.64.0.1", "100.127.255.254", "127.0.0.1", "127.9.9.9", "169.254.169.254", "172.16.0.1", "172.31.255.255",
      "192.0.0.8", "192.0.2.1", "192.88.99.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "239.1.1.1", "240.0.0.1", "255.255.255.255",
      "::", "::1", "fe80::1", "fe80::1%wlan0", "fec0::1", "fc00::1", "fd12:3456::1", "ff02::1", "2001:db8::1", "2001::1", "3fff::1", "100::1", "5f00::1",
      "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:192.168.0.1", "::127.0.0.1", "::8.8.8.8",
      "64:ff9b::7f00:1", "64:ff9b::10.0.0.1", "64:ff9b:1::808:808", "2002:7f00:1::", "2002:c0a8:101::1", "", "nonsense", "1.2.3",
    ]) expect(isPublicAddress(ip), ip).toBe(false);
  });
});

describe("visiting a link", () => {
  it("never connects for a link it shouldn't visit, however the address is written", async () => {
    site = html("<title>Secret</title>");
    for (const link of [
      "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://0177.0.0.1/", "http://127.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[64:ff9b::7f00:1]/",
      "http://169.254.169.254/latest/meta-data", "http://192.168.1.1/", "http://0/", "http://shop.test:8080/", "https://shop.test:5432/", "http://me:pw@shop.test/", "http://me@shop.test/",
      "ftp://shop.test/", "file:///etc/passwd", "javascript:alert(1)", "not a link",
    ]) expect(await linkPreview(link), link).toEqual(nothing);
    expect([net.sent, net.asked]).toEqual([[], []]);
  });

  it("refuses a name that leads to a private address, even beside a public one", async () => {
    site = html("<title>Secret</title>");
    net.dns = { "localhost": [["127.0.0.1"]], "inside.test": [["10.0.0.5"]], "mixed.test": [[PUBLIC, "192.168.0.1"]], "six.test": [["fd00::1"]], "none.test": [[]] };
    for (const host of [...Object.keys(net.dns), "unknown.test"]) expect(await linkPreview(`http://${host}/`), host).toEqual(nothing);
    expect(net.connected).toEqual([]);
  });

  it("connects to the address it checked, asking only once, so a name can't change its answer", async () => {
    net.dns["shop.test"] = [[PUBLIC], ["127.0.0.1"]];
    site = html("<title>Shop</title>");
    expect(await linkPreview("https://shop.test/")).toEqual({ title: "Shop", picture: null });
    expect([net.asked, net.connected]).toEqual([["shop.test"], [PUBLIC]]);
  });

  it("says nothing about the person", async () => {
    let got: IncomingMessage["headers"] = {};
    site = (req, res) => { got = req.headers; html("<title>Shop</title>", { "set-cookie": "id=1" })(req, res); };
    await linkPreview("https://shop.test/a?b=1");
    expect(got).toEqual({ host: "shop.test", "user-agent": "Mozilla/5.0 (compatible; Atlas)", accept: "text/html", "accept-encoding": "gzip, br", connection: "close" });
  });

  it("follows three redirects and no more, checking each one", async () => {
    site = (req, res) => {
      const left = Number(req.url!.slice(1));
      if (!left) return html("<title>There</title>")(req, res);
      res.writeHead(302, { location: `/${left - 1}`, "set-cookie": "id=1" }); res.end();
    };
    expect((await linkPreview("https://shop.test/3")).title).toBe("There");
    expect(net.sent.every((r) => !("cookie" in r.headers) && !("referer" in r.headers))).toBe(true);
    expect((await linkPreview("https://shop.test/4")).title).toBeNull();
  });

  it("won't be redirected inside, to another port, or from https down to http", async () => {
    net.dns["inside.test"] = [["10.0.0.5"]];
    for (const location of ["http://127.0.0.1/", "https://127.0.0.1/", "https://inside.test/", "https://shop.test:8443/", "https://a:b@shop.test/", "http://shop.test/", "file:///etc/passwd", "https://["]) {
      net.sent = []; net.connected = [];
      site = (req, res) => { if (req.url === "/go") { res.writeHead(301, { location }); res.end(); } else html("<title>Secret</title>")(req, res); };
      expect(await linkPreview("https://shop.test/go"), location).toEqual(nothing);
      expect(net.connected, location).toEqual([PUBLIC]);
    }
    site = (req, res) => { if (req.url === "/go") { res.writeHead(301, { location: "https://shop.test/" }); res.end(); } else html("<title>Up</title>")(req, res); };
    expect((await linkPreview("http://shop.test/go")).title).toBe("Up");
  });

  it("reads only web pages, and only when they answer properly", async () => {
    for (const type of ["application/json", "image/png", "text/plain", "text/htmlx", ""]) { site = html("<title>No</title>", { "content-type": type }); expect(await linkPreview("https://shop.test/"), type).toEqual(nothing); }
    site = (_, res) => { res.writeHead(404, { "content-type": "text/html" }); res.end("<title>Not found</title>"); };
    expect(await linkPreview("https://shop.test/")).toEqual(nothing);
    site = html("<title>Odd</title>", { "content-encoding": "zstd" });
    expect(await linkPreview("https://shop.test/")).toEqual(nothing);
  });

  it("opens gzip and brotli, and stops early in a page that never ends or swells up", async () => {
    site = html(gzipSync("<title>Zipped</title>"), { "content-encoding": "gzip" });
    expect((await linkPreview("https://shop.test/")).title).toBe("Zipped");
    site = html(brotliCompressSync("<title>Squeezed</title>"), { "content-encoding": "br" });
    expect((await linkPreview("https://shop.test/")).title).toBe("Squeezed");

    const late = Buffer.concat([Buffer.alloc(900_000, 32), Buffer.from("<title>Late</title>")]);
    site = html(late);
    expect((await linkPreview("https://shop.test/")).title).toBeNull();
    site = html(gzipSync(late), { "content-encoding": "gzip" });
    expect((await linkPreview("https://shop.test/")).title).toBe("Late");

    // 300 MB of spaces in a small file: the title is past the limit, so it is never reached.
    const bomb = gzipSync(Buffer.concat([Buffer.alloc(300_000_000, 32), Buffer.from("<title>Boom</title>")]), { level: 1 });
    site = html(bomb, { "content-encoding": "gzip" });
    const before = process.memoryUsage().arrayBuffers;
    expect(await linkPreview("https://shop.test/")).toEqual(nothing);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(50_000_000);

    let closed = false;
    site = (_, res) => {
      res.writeHead(200, { "content-type": "text/html" }); res.write("<title>Endless</title>");
      const more = () => { while (!closed && res.write(Buffer.alloc(64_000, 32))); };
      res.on("drain", more).on("close", () => { closed = true; }); more();
    };
    expect((await linkPreview("https://shop.test/")).title).toBe("Endless");
    await vi.waitFor(() => expect(closed).toBe(true));
  });

  it("gives up on a slow site, and keeps the title if only the picture is slow", async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const limit = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(200));
    site = (req, res) => { if (req.url === "/") html('<title>Shop</title><meta property="og:image" content="/slow">')(req, res); };
    expect(await linkPreview("https://shop.test/")).toEqual({ title: "Shop", picture: null });
    expect(await linkPreview("https://shop.test/slow")).toEqual(nothing);
    expect(limit.mock.calls).toEqual([[6_000], [6_000]]);
  });

  it("keeps a picture only if its bytes are one, and it isn't huge", async () => {
    const page = '<title>Shop</title><meta property="og:image" content="//img.test/a?x=1&amp;y=2">';
    let picture: Buffer = png, type = "text/plain";
    site = (req, res) => { if (req.headers.host === "img.test") { res.writeHead(200, { "content-type": type }); res.end(picture); } else html(page)(req, res); };
    expect(await linkPreview("https://shop.test/")).toEqual({ title: "Shop", picture: png });
    expect(net.sent[1].url).toBe("https://img.test/a?x=1&y=2");
    type = "image/png";
    for (const bad of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), Buffer.from("<html>not a picture</html>"), Buffer.concat([Buffer.from("OggS"), Buffer.alloc(50)]), Buffer.alloc(0), Buffer.concat([png, Buffer.alloc(5_000_000)])]) {
      picture = bad;
      expect(await linkPreview("https://shop.test/")).toEqual({ title: "Shop", picture: null });
    }
  });

  it("checks the picture's address like any other, and asks for it over https", async () => {
    net.dns["inside.test"] = [["10.0.0.5"]];
    for (const [image, asked] of [["http://127.0.0.1/a.png", 1], ["https://inside.test/a.png", 2], ["https://img.test:8080/a.png", 1], ["file:///a.png", 1], ["data:image/png;base64,AAAA", 1], ["http://img.test/a.png", 2]] as const) {
      net.sent = []; net.connected = [];
      site = (req, res) => (req.url === "/" ? html(`<title>Shop</title><meta name="twitter:image" content="${image}">`)(req, res) : res.end(png));
      const { title, picture } = await linkPreview("https://shop.test/");
      expect([title, picture !== null, net.sent.length], image).toEqual(["Shop", image.includes("/img.test/"), asked]);
      expect(net.sent.every((r) => r.url.startsWith("https:"))).toBe(true);
    }
  });
});

describe("reading a page", () => {
  it("prefers the title and picture made for sharing", () => {
    expect(readHtml(`<head><title>Plain | Shop</title><META content='Seiko "5"' name=twitter:title><meta property="og:title" content="Seiko 5 > the rest" /><meta property=og:image content=/a.jpg></head>`)).toEqual({ title: "Seiko 5 > the rest", image: "/a.jpg" });
    expect(readHtml(`<title data-x="1">\n Plain \n title </title><meta name="twitter:image" content="b.png">`)).toEqual({ title: "Plain title", image: "b.png" });
    expect(readHtml(`<meta property="og:title" content=" "><title>Fallback</title>`).title).toBe("Fallback");
    expect(readHtml("<p>nothing</p>")).toEqual({ title: null, image: null });
  });
  it("turns entities into text once, and keeps tags as harmless text", () => {
    expect(readHtml("<title>Tom &amp; Jerry&#39;s &#x201C;best&#x201d; &lt;b&gt; &amp;lt; &bogus; &constructor;</title>").title).toBe("Tom & Jerry's “best” <b> &lt; &bogus; &constructor;");
    expect(readHtml("<title>a&#0;b&#xD800;c&#x110000;d&#99999999;</title>").title).toBe("a b\ufffdc\ufffdd\ufffd");
  });
  it("drops control characters and text direction tricks, and cuts long titles without breaking a letter", () => {
    expect(readHtml("<title>a\u0000\u0007b\u202Egpj.exe\u2066</title>").title).toBe("a bgpj.exe");
    expect(readHtml(`<title>${"😀".repeat(500)}</title>`).title).toBe("😀".repeat(200));
  });
  it("stays quick on a page built to be slow", () => {
    const start = Date.now();
    for (const bad of ["<meta ", "<title ", "<title>", '<meta a="', "<meta a =", "<meta" + " ".repeat(50)]) readHtml(bad.repeat(Math.ceil(1_040_000 / bad.length)));
    readHtml(`<meta ${"a".repeat(1_040_000)}`); readHtml(`<title${" ".repeat(1_040_000)}`); readHtml(`<title>${"&".repeat(1_040_000)}`);
    expect(Date.now() - start).toBeLessThan(2_000);
  });
});

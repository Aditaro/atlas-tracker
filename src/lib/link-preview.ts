import "server-only";

import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, isIPv4, type LookupFunction } from "node:net";
import { pipeline } from "node:stream";
import { createBrotliDecompress, createGunzip } from "node:zlib";
import { sniffFile } from "@/lib/file-sniff";

/**
 * The title and picture of a page someone saved a link to. This is the server visiting an address a person
 * typed, so it only ever connects to public addresses, reads a little, and says nothing about them.
 */
const TIME_MS = 6_000;
const MAX_HTML = 512_000;
const MAX_PICTURE = 5_000_000;
const MAX_REDIRECTS = 3;

const notPublic = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) notPublic.addSubnet(address, bits);

/** Whether an address is on the open internet: not this device, the home network, or anything reserved. */
export function isPublicAddress(ip: string): boolean {
  if (isIPv4(ip)) return !notPublic.check(ip);
  if (!URL.canParse(`http://[${ip}]`)) return false;
  const [head, tail] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split("::").map((half) => (half ? half.split(":") : []));
  const parts = [...head, ...(tail ? [...Array(8 - head.length - tail.length).fill("0"), ...tail] : [])].map((part) => parseInt(part, 16));
  // An IPv4 address in IPv6 clothes, as mobile networks use: what counts is the one inside.
  const prefix = parts.slice(0, 6).map((part) => part.toString(16)).join(":");
  if (prefix === "0:0:0:0:0:ffff" || prefix === "64:ff9b:0:0:0:0") return isPublicAddress([parts[6] >> 8, parts[6] & 255, parts[7] >> 8, parts[7] & 255].join("."));
  // Otherwise only 2000::/3 is public, less its special ranges: 2001::/23, 2001:db8::/32, 2002::/16 and 3fff::/20.
  return parts[0] >> 13 === 1 && !(parts[0] === 0x2001 && (parts[1] < 0x200 || parts[1] === 0xdb8)) && parts[0] !== 0x2002 && !(parts[0] === 0x3fff && parts[1] < 0x1000);
}

/** Node connects to exactly what this hands back, so a name can't be public when checked and private when used. */
const publicOnly: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error, "");
    if (!found.length || !found.every((f) => isPublicAddress(f.address))) return done(new Error("Not a public address"), "");
    if (options.all) done(null, found);
    else done(null, found[0].address, found[0].family);
  });

function mayVisit(url: URL): boolean {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // An address written as a number is never looked up, so it is checked here. URL has already undone 0x7f.1 and the like.
  return /^https?:$/.test(url.protocol) && ["", "80", "443"].includes(url.port) && !url.username && !url.password && (!isIP(host) || isPublicAddress(host));
}

async function open(url: URL, accept: string, signal: AbortSignal): Promise<{ url: URL; reply: IncomingMessage }> {
  for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
    if (!mayVisit(url)) break;
    const reply = await new Promise<IncomingMessage>((answer, fail) => {
      const send = url.protocol === "https:" ? httpsRequest : httpRequest;
      send(url, { agent: false, lookup: publicOnly, signal, headers: { "user-agent": "Mozilla/5.0 (compatible; Atlas)", accept, "accept-encoding": "gzip, br" } }, answer).on("error", fail).end();
    });
    if (reply.statusCode === 200) return { url, reply };
    reply.destroy();
    if (![301, 302, 303, 307, 308].includes(reply.statusCode!) || !reply.headers.location) break;
    const next = new URL(reply.headers.location, url);
    if (url.protocol === "https:" && next.protocol !== "https:") break;
    url = next;
  }
  throw new Error("Not somewhere Atlas will go");
}

/** Up to `limit` bytes, or twice that once unzipped (YouTube's title comes that late), and then it hangs up. */
async function read(reply: IncomingMessage, limit: number): Promise<Buffer> {
  const encoding = reply.headers["content-encoding"]?.toLowerCase() ?? "identity";
  const unzip = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : null;
  if (!unzip && encoding !== "identity") { reply.destroy(); throw new Error("Unknown encoding"); }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of unzip ? pipeline(reply, unzip, () => {}) : reply) {
    chunks.push(chunk); size += chunk.length;
    if (size > (unzip ? 2 * limit : limit)) break;
  }
  return Buffer.concat(chunks);
}

/** Never throws: with no answer, or a wrong one, there is simply no title or picture. */
export async function linkPreview(link: string): Promise<{ title: string | null; picture: Buffer | null }> {
  const signal = AbortSignal.timeout(TIME_MS);
  let title: string | null = null;
  try {
    const page = await open(new URL(link), "text/html", signal);
    const type = page.reply.headers["content-type"] ?? "";
    if (!/^text\/html\s*(;|$)/i.test(type)) { page.reply.destroy(); return { title, picture: null }; }
    const found = readHtml(asText(await read(page.reply, MAX_HTML), type));
    title = found.title;
    if (!found.image) return { title, picture: null };
    const image = new URL(found.image, page.url);
    if (page.url.protocol === "https:" && image.protocol === "http:") image.protocol = "https:"; // as a browser would
    const picture = await read((await open(image, "image/webp,image/png,image/jpeg", signal)).reply, MAX_PICTURE);
    return { title, picture: picture.length <= MAX_PICTURE && sniffFile(picture)?.kind === "photo" ? picture : null };
  } catch {
    return { title, picture: null };
  }
}

function asText(bytes: Buffer, type: string): string {
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(`${type} ${bytes.toString("latin1", 0, 1_024)}`)?.[1];
  try { return new TextDecoder(label).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

/** What a page calls itself. The text is a stranger's: show it as text, never as HTML. */
export function readHtml(html: string): { title: string | null; image: string | null } {
  const meta = new Map<string, string>();
  // Both the number of tags and how much of each is read are capped, so a hostile page can't keep the phone busy.
  let tags = 0;
  for (const tag of html.matchAll(/<meta\s/gi)) {
    if (++tags > 300) break;
    const its = attributes(html.slice(tag.index + 5, tag.index + 5_000));
    const key = (its.get("property") ?? its.get("name"))?.toLowerCase(), content = plain(its.get("content") ?? "");
    if (key && content && !meta.has(key)) meta.set(key, content);
  }
  const start = /<title[\s>]/i.exec(html)?.index;
  const own = start === undefined ? "" : (/^<title[^>]*>([^]*?)(?:<\/title|$)/i.exec(html.slice(start, start + 5_000))?.[1] ?? "");
  const title = meta.get("og:title") ?? meta.get("twitter:title") ?? plain(own);
  return { title: [...title].slice(0, 200).join("").trim() || null, image: meta.get("og:image") ?? meta.get("twitter:image") ?? null };
}

function attributes(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  const next = /\s*(?:\/|([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?)/y; // stops at the closing >
  for (let m = next.exec(tag); m; m = next.exec(tag)) if (m[1] && !found.has(m[1].toLowerCase())) found.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? "");
  return found;
}

const ENTITIES = new Map(Object.entries({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", middot: "·", bull: "•", copy: "©", reg: "®", trade: "™" }));

/** Entities decoded once, then no control characters and nothing that flips the reading direction. */
function plain(text: string): string {
  return text.replace(/&(?:#(\d{1,8})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (all, decimal, hex, name) => {
    if (name) return ENTITIES.get(name.toLowerCase()) ?? all;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "\ufffd" : String.fromCodePoint(code);
  }).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/[\s\p{Cc}]+/gu, " ").trim();
}

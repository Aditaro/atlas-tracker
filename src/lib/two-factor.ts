import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;

function encryptionKey(): Buffer {
  const encoded = process.env.TOTP_ENCRYPTION_KEY;
  if (!encoded) throw new Error("TOTP_ENCRYPTION_KEY is not set");
  const key = Buffer.from(encoded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (key.length !== 32) throw new Error("TOTP_ENCRYPTION_KEY must decode to exactly 32 bytes");
  return key;
}

export function generateTotpSecret() {
  return base32Encode(randomBytes(20));
}

export function encryptTotpSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${ciphertext.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}`;
}

export function decryptTotpSecret(payload: string) {
  const [version, encodedIv, encodedCiphertext, encodedTag] = payload.split(".");
  if (version !== "v1" || !encodedIv || !encodedCiphertext || !encodedTag) throw new Error("Invalid encrypted TOTP secret");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(encodedIv, "base64url"));
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encodedCiphertext, "base64url")), decipher.final()]).toString("utf8");
}

/** Build a standards-compatible URI; authenticator apps can scan/type this data. */
export function totpAuthUri({ secret, account, issuer }: { secret: string; account: string; issuer: string }) {
  const label = `${issuer}:${account}`;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${TOTP_PERIOD_SECONDS}`;
}

export function totpCode(secret: string, epochSeconds = Math.floor(Date.now() / 1000)) {
  return hotp(secret, Math.floor(epochSeconds / TOTP_PERIOD_SECONDS));
}

/** Accept the adjacent window too, so a normally-drifting phone is not locked out. */
export function verifyTotp(secret: string, candidate: string, epochSeconds = Math.floor(Date.now() / 1000)) {
  const code = candidate.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return false;
  const counter = Math.floor(epochSeconds / TOTP_PERIOD_SECONDS);
  return [-1, 0, 1].some((offset) => safeEqual(code, hotp(secret, counter + offset)));
}

export function generateRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const raw = base32Encode(randomBytes(8)).slice(0, 12);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}

export function normaliseRecoveryCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

function hotp(secret: string, counter: number) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", base32Decode(secret)).update(bytes).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
}

function safeEqual(a: string, b: string) {
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function base32Encode(bytes: Uint8Array) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return bits > 0 ? output + BASE32[(value << (5 - bits)) & 31] : output;
}

function base32Decode(input: string) {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of input.toUpperCase().replace(/[\s-]/g, "")) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Invalid TOTP secret");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

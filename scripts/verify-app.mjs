/**
 * Non-destructive smoke test for a running production Atlas instance.
 *
 * This checks deployment prerequisites for an installable, authenticated PWA;
 * it does not log in or touch a person's records. Set APP_URL to a Tailscale
 * HTTPS address to run the same checks through the phone-facing endpoint.
 */
const rawBaseUrl = process.env.APP_URL || "http://127.0.0.1:3000";
let baseUrl;

try {
  baseUrl = new URL(rawBaseUrl);
} catch {
  console.error("APP_URL must be a complete http(s) URL, for example https://atlas.example.ts.net");
  process.exit(1);
}

if (!/^https?:$/.test(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
  console.error("APP_URL must be an http(s) URL without embedded credentials.");
  process.exit(1);
}

const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname);
if (baseUrl.protocol !== "https:" && !isLocalHost) {
  console.error("A phone-facing APP_URL must use HTTPS. Use Tailscale Serve rather than plain HTTP.");
  process.exit(1);
}

const request = async (path, options = {}) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetch(new URL(path, baseUrl), { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timeout);
  }
};

try {
  const health = await request("/api/health");
  const healthBody = await health.json().catch(() => null);
  if (!health.ok || healthBody?.status !== "ok") {
    throw new Error(`health endpoint returned ${health.status}`);
  }

  const manifestResponse = await request("/manifest.webmanifest");
  const manifest = await manifestResponse.json().catch(() => null);
  if (!manifestResponse.ok || manifest?.display !== "standalone" || !Array.isArray(manifest.icons) || manifest.icons.length === 0) {
    throw new Error(`manifest is incomplete (status ${manifestResponse.status})`);
  }

  const serviceWorker = await request("/sw.js");
  if (!serviceWorker.ok) throw new Error(`service worker returned ${serviceWorker.status}`);

  // No cookies are sent. This confirms the protected application boundary is
  // live without needing a test account or printing session information.
  const home = await request("/", { redirect: "manual" });
  const location = home.headers.get("location") || "";
  if (![302, 303, 307, 308].includes(home.status) || !location.includes("/login")) {
    throw new Error(`signed-out home did not redirect to login (status ${home.status})`);
  }

  console.log(`Atlas runtime verification passed for ${baseUrl.origin}`);
} catch (error) {
  console.error(`Atlas runtime verification failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

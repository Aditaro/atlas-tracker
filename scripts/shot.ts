/**
 * Screenshot authenticated pages during development.
 *
 *   npx tsx scripts/shot.ts /            out.png  [width] [height]
 *
 * Logs in over the real API, carries the session cookie into a headless
 * Chrome, and captures the page. Development tooling only — it needs the dev
 * server running and credentials in LT_EMAIL / LT_PASSWORD.
 */
import "dotenv/config";
import puppeteer from "puppeteer-core";

const [path = "/", out = "shot.png", w = "430", h = "932"] =
  process.argv.slice(2);

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

async function main() {
  const email = process.env.LT_EMAIL;
  const password = process.env.LT_PASSWORD;
  if (!email || !password) {
    console.error("Set LT_EMAIL and LT_PASSWORD to log in.");
    process.exit(1);
  }

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok) {
    console.error(`Login failed: ${login.status} ${await login.text()}`);
    process.exit(1);
  }

  const setCookie = login.headers.get("set-cookie") ?? "";
  const value = /lt_session=([^;]+)/.exec(setCookie)?.[1];
  if (!value) {
    console.error("No session cookie came back from the login endpoint.");
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({
      width: Number(w),
      height: Number(h),
      deviceScaleFactor: 2,
    });
    await page.setCookie({
      name: "lt_session",
      value,
      domain: "localhost",
      path: "/",
      httpOnly: true,
    });
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle0" });
    await page.screenshot({ path: out, fullPage: false });
    console.log(`Wrote ${out} (${path} at ${w}x${h})`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

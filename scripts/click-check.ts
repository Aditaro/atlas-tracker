/**
 * End-to-end check that tapping a habit on Today actually persists.
 *
 * Drives a real browser rather than the API, so it exercises the optimistic
 * update, the mutation, and the server round-trip together — the parts that
 * curl can't see.
 *
 *   LT_EMAIL=… LT_PASSWORD=… npx tsx scripts/click-check.ts
 */
import "dotenv/config";
import puppeteer from "puppeteer-core";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

async function main() {
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: process.env.LT_EMAIL,
      password: process.env.LT_PASSWORD,
    }),
  });
  const value = /lt_session=([^;]+)/.exec(
    login.headers.get("set-cookie") ?? "",
  )?.[1];
  if (!value) throw new Error("login failed");

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 430, height: 932 });
    await page.setCookie({
      name: "lt_session",
      value,
      domain: "localhost",
      path: "/",
    });
    await page.goto(BASE, { waitUntil: "networkidle0" });

    const rows = () =>
      page.$$eval('button[aria-pressed]', (els) =>
        els.map((el) => ({
          name: el.querySelector("span > span")?.textContent?.trim() ?? "?",
          pressed: el.getAttribute("aria-pressed") === "true",
        })),
      );

    const before = await rows();
    const target = before.findIndex((r) => !r.pressed);
    if (target === -1) throw new Error("every habit is already done");
    console.log(`Tapping "${before[target].name}" (currently unchecked)`);

    const buttons = await page.$$('button[aria-pressed]');
    await buttons[target].click();

    // Optimistic state should flip immediately, before any network reply.
    await page.waitForFunction(
      (i) =>
        document
          .querySelectorAll("button[aria-pressed]")
          [i]?.getAttribute("aria-pressed") === "true",
      { timeout: 2000 },
      target,
    );
    console.log("  optimistic flip: OK");

    await page.waitForNetworkIdle({ idleTime: 800 });

    // Reload from the server — this is what proves it actually persisted.
    await page.reload({ waitUntil: "networkidle0" });
    const after = await rows();
    const persisted = after[target]?.pressed;
    console.log(`  persisted after reload: ${persisted ? "OK" : "FAILED"}`);

    // Put it back so the script is safe to re-run.
    const reset = await page.$$('button[aria-pressed]');
    await reset[target].click();
    await page.waitForNetworkIdle({ idleTime: 800 });
    console.log("  reverted to original state");

    if (!persisted) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

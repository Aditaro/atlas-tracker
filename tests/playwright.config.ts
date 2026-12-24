import { defineConfig } from "@playwright/test";

/**
 * A simulated person using the phone app: `npm run build && npm run test:e2e`.
 * Uses the installed Chrome (set CHROME_CHANNEL to change it) and only temporary data.
 */
export default defineConfig({
  testDir: ".",
  globalSetup: "./journeys-server.ts",
  // One person, one phone, in order: each step builds on what they did before.
  workers: 1,
  fullyParallel: false,
  timeout: 12_000,
  expect: { timeout: 4_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "../test-results/report" }]],
  outputDir: "../test-results/run",
  use: {
    baseURL: "http://127.0.0.1:43217",
    channel: process.env.CHROME_CHANNEL ?? "chrome",
    // Pixel 9 Pro XL
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    storageState: "test-results/phone.json",
    permissions: ["microphone", "camera"],
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});

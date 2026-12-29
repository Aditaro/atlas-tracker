import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  // The service worker only gets in the way while iterating locally.
  disable: process.env.NODE_ENV === "development",
});

/**
 * Security headers.
 *
 * Threat model, stated plainly so these aren't cargo-culted: the app holds
 * financial and health data, is reachable only over a private tailnet, and has
 * exactly one user. So the realistic risks are a stolen/unlocked device, the
 * app being framed or leaking its URL to a third party, and a compromised
 * dependency phoning home — not a hostile visitor, since there isn't one.
 *
 * connect-src is 'self' only: nothing in this app should ever talk to a third
 * party, so any attempt is a bug or a compromise, and the browser stops it.
 */
const securityHeaders = [
  // Nothing may frame this app.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never leak an app URL (which can carry record ids) to another origin.
  { key: "Referrer-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(), interest-cohort=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      /*
       * Next injects inline bootstrap scripts; a nonce would need per-request
       * rendering of every static page. 'self' plus no third-party origins is
       * the meaningful part here.
       *
       * 'unsafe-eval' is DEVELOPMENT ONLY — React's dev build uses eval() to
       * rebuild stack traces across environments, and without it the console
       * fills with errors. React never evals in production, so the shipped
       * policy stays strict. Don't be tempted to add it unconditionally to
       * silence a dev warning.
       */
      process.env.NODE_ENV === "development"
        ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
        : "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Next 16's default CLI probe intermittently truncates `tsc --showConfig`
  // output in this Node 20 environment. TypeScript 5 still exposes its stable
  // compiler API, so use that supported path for reliable production builds.
  experimental: {
    useTypeScriptCli: false,
  },

  // Emits a self-contained server for the Docker image.
  output: "standalone",
  // What the running server never loads: `next dev`, the build, the edge runtime and image resizing.
  // Whatever only these need goes with them. scripts/bundle.mjs stops if anything new starts to ask for one.
  outputFileTracingExcludes: {
    "next-server": [
      "**/next/dist/server/lib/router-utils/setup-dev-bundler.js",
      "**/next/dist/server/dev/next-dev-server.js",
      "**/next/dist/server/web/sandbox/**",
      "**/next/dist/server/next-typescript.js",
      "**/next/dist/build/swc/**",
      "**/next/dist/lib/typescript/runTypeCheck*.js",
      "**/next/dist/telemetry/storage.js",
      "**/next/dist/experimental/testmode/**",
      "**/next/dist/compiled/watchpack/**",
      "**/node_modules/sharp/**",
      "**/node_modules/@img/**",
    ],
  },

  // Unused: uploads are resized in the browser. Off, so nothing needs the sharp binaries.
  images: { unoptimized: true },

  // Don't advertise the framework version to anything that asks.
  poweredByHeader: false,

  // There's an unrelated package-lock.json above this directory; without an
  // explicit root Turbopack walks up and picks the wrong one.
  turbopack: { root: import.meta.dirname },

  /** Decisions became ordinary notes; the routine and recipe lists are the first thing on their own sections. */
  async redirects() {
    return [
      { source: "/decisions/:id", destination: "/notes/:id", permanent: false },
      { source: "/decisions/:path*", destination: "/notes", permanent: false },
      { source: "/fitness/routines", destination: "/fitness", permanent: false },
      { source: "/food/recipes", destination: "/food", permanent: false },
    ];
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSerwist(nextConfig);

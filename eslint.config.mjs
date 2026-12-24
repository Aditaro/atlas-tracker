import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // A browser pop-up shows the page's address in its title: use confirmFirst instead.
  { rules: { "no-alert": "error" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // Other working copies of this project, with their own builds.
    ".claude/**",
    "test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Serwist compiles the service worker into public/ at build time.
    "public/sw.js",
    "public/swe-worker*.js",
    "src/db/migrations/**",
  ]),
]);

export default eslintConfig;

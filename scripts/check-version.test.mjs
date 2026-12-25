import assert from "node:assert/strict";
import { test } from "node:test";
import { nextVersion } from "./check-version.mjs";

const log = (unreleased, last = "1.4.2") => `# Changelog\n\n## Unreleased\n\n${unreleased}\n## ${last} (2026-01-31)\n\n### New\n\n- Older\n`;

test("the changelog decides the next version", () => {
  assert.equal(nextVersion(log("")), "1.4.2");
  assert.equal(nextVersion(log("### Fixed\n\n- A bug\n")), "1.4.3");
  assert.equal(nextVersion(log("### Fixed\n\n- A bug\n\n### New\n\n- A thing\n")), "1.5.0");
  assert.equal(nextVersion(log("### New\n\n- A thing\n\n### Breaking\n\n- Old backups\n")), "2.0.0");
  assert.equal(nextVersion(log("### Breaking\n\n- Old backups\n", "0.7.0")), "0.8.0");
  assert.throws(() => nextVersion("# Changelog\n"));
});

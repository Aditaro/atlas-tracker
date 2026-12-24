import assert from "node:assert/strict";
import test from "node:test";

import { containerDatabaseUrl } from "./container-db-url.mjs";

test("builds the Compose-only URL and encodes reserved credential characters", () => {
  const url = new URL(containerDatabaseUrl({ POSTGRES_USER: "atlas@home", POSTGRES_PASSWORD: "a/b:c@d", POSTGRES_DB: "atlas" }));
  assert.equal(url.hostname, "db");
  assert.equal(url.port, "5432");
  assert.equal(url.username, "atlas%40home");
  assert.equal(url.password, "a%2Fb%3Ac%40d");
  assert.equal(url.pathname, "/atlas");
});

test("preserves an explicit container-only override", () => {
  assert.equal(
    containerDatabaseUrl({ DATABASE_URL_DOCKER: "postgres://user:pass@db:5432/atlas", POSTGRES_USER: "ignored", POSTGRES_PASSWORD: "ignored", POSTGRES_DB: "ignored" }),
    "postgres://user:pass@db:5432/atlas",
  );
});

test("requires all Compose database credentials when no override exists", () => {
  assert.throws(() => containerDatabaseUrl({ POSTGRES_USER: "atlas", POSTGRES_DB: "atlas" }), /POSTGRES_PASSWORD/);
});

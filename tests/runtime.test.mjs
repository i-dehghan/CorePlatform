import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "../dist/packages/runtime/src/index.js";
test("service database cannot be shared or adopted from another schema", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wcp-owner-"));
  let db;
  try {
    db = new Database({ name: "one", dataDir: dir });
    await db.migrate("one", "CREATE TABLE IF NOT EXISTS example(id integer)");
    await db.onModuleDestroy();
    db = undefined;
    db = new Database({ name: "two", dataDir: dir });
    await assert.rejects(
      db.migrate("two", "CREATE TABLE other(id integer)"),
      /another service/,
    );
    await db.onModuleDestroy();
    db = undefined;
    db = new Database({ name: "one", dataDir: dir });
    await db.migrate("one", "CREATE TABLE IF NOT EXISTS example(id integer)");
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::integer AS n FROM information_schema.tables WHERE table_name='other'",
        )
      )[0].n,
      0,
    );
    await db.onModuleDestroy();
    db = undefined;
    db = new Database({ name: "one", dataDir: "memory://" });
    await db.query("CREATE TABLE unrelated(id integer)");
    await assert.rejects(
      db.migrate("one", "CREATE TABLE new_data(id integer)"),
      /not empty/,
    );
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::integer AS n FROM information_schema.tables WHERE table_name='wcp_database_owner'",
        )
      )[0].n,
      0,
    );
  } finally {
    await db?.onModuleDestroy();
    rmSync(dir, { recursive: true, force: true });
  }
});

import { service as notification } from "../dist/services/notification/src/index.js";
import { withService } from "./harness.mjs";
import {
  CorePlatformClient,
  CorePlatformError,
} from "../dist/packages/sdk/src/index.js";
test("framework-independent client uses scoped token and exposes sanitized errors", async () =>
  withService(notification, async ({ base, deny }) => {
    const client = new CorePlatformClient({
      baseUrl: base,
      resource: "notification-a",
      token: async () => "tenant-a",
      allowLoopbackHttp: true,
    });
    assert.deepEqual(
      await client.json("GET", "/api/v1/notification/messages"),
      [],
    );
    deny("tenant-a", "notification.read");
    await assert.rejects(
      client.json("GET", "/api/v1/notification/messages"),
      (e) =>
        e instanceof CorePlatformError &&
        e.status === 403 &&
        !!e.requestId &&
        !e.message.includes("tenant-a"),
    );
    await assert.rejects(
      client.json("GET", "//example.invalid/api/v1/notification/messages"),
    );
    assert.throws(
      () =>
        new CorePlatformClient({
          baseUrl: "http://example.invalid/",
          resource: "notification-a",
          token: async () => "tenant-a",
          allowLoopbackHttp: true,
        }),
    );
  }));

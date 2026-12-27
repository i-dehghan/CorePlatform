import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/notification/src/index.js";
import { withService } from "./harness.mjs";
const root = "/api/v1/notification";
test("notification versioned templates, private sandbox, idempotency, concurrency, and access", async () =>
  withService(service, async ({ request, deny, setIdentityDown }) => {
    const post = (path, body, token = "tenant-a") =>
      request("POST", root + path, { body, token });
    const template = {
      code: "welcome",
      channel: "email",
      subject: "Welcome {{name}}",
      body: "Hello {{name}}",
    };
    let r = await post("/templates", template);
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal((await r.json()).version, 1);
    r = await post("/templates", { ...template, body: "New {{name}}" });
    assert.equal((await r.json()).version, 2);
    const message = {
      template: "welcome",
      version: 1,
      recipient: "person@example.invalid",
      variables: { name: "A" },
      idempotencyKey: "request-1",
    };
    const queued = await Promise.all(
      Array.from({ length: 5 }, () => post("/messages", message)),
    );
    for (const a of queued) assert.equal(a.status, 201, await a.clone().text());
    const jobs = await Promise.all(queued.map((a) => a.json()));
    assert.equal(new Set(jobs.map((x) => x.id)).size, 1);
    const id = jobs[0].id;
    assert.equal(
      (await post("/messages", { ...message, variables: { name: "B" } }))
        .status,
      409,
    );
    assert.equal(
      (
        await post("/messages", {
          ...message,
          idempotencyKey: "x",
          variables: { oops: "A" },
        })
      ).status,
      400,
    );
    assert.equal((await post("/messages", message, "tenant-b")).status, 404);
    assert.equal(
      (await request("GET", root + "/sandbox/inbox/" + id)).status,
      404,
    );
    const dispatch = await Promise.all(
      Array.from({ length: 4 }, () => post("/sandbox/dispatch", {})),
    );
    const delivered = await Promise.all(dispatch.map((a) => a.json()));
    assert.equal(
      delivered.reduce((n, x) => n + x.processed, 0),
      1,
    );
    r = await request("GET", root + "/sandbox/inbox/" + id);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).body, "Hello A");
    assert.equal(
      (
        await request("GET", root + "/sandbox/inbox/" + id, {
          token: "tenant-b",
        })
      ).status,
      404,
    );
    r = await request("GET", root + "/messages", { token: "tenant-b" });
    assert.deepEqual(await r.json(), []);
    r = await post("/messages", {
      ...message,
      idempotencyKey: "later",
      delaySeconds: 3600,
    });
    assert.equal(r.status, 201);
    r = await post("/sandbox/dispatch", {});
    assert.equal((await r.json()).processed, 0);
    r = await post("/messages", { ...message, idempotencyKey: "failed" });
    const failed = await r.json();
    r = await post("/sandbox/dispatch", { outcome: "failed" });
    assert.equal((await r.json()).processed, 1);
    assert.equal(
      (await request("GET", root + "/sandbox/inbox/" + failed.id)).status,
      404,
    );
    r = await request("GET", root + "/messages?limit=1");
    const first = (await r.json())[0];
    r = await request(
      "GET",
      root +
        "/messages?limit=1&before=" +
        encodeURIComponent(first.createdAt) +
        "&beforeId=" +
        first.id,
    );
    assert.equal(r.status, 200);
    assert.notEqual((await r.json())[0].id, first.id);
    deny("tenant-a", "notification.send");
    assert.equal(
      (await post("/messages", { ...message, idempotencyKey: "denied" }))
        .status,
      403,
    );
    setIdentityDown(true);
    assert.equal((await request("GET", root + "/messages")).status, 503);
  }));

import { spawn } from "node:child_process";
import { once } from "node:events";
test(
  "native PostgreSQL independent worker delivers queued sandbox messages",
  { skip: process.env.WCP_TEST_NATIVE_POSTGRES !== "1" },
  async () =>
    withService(service, async ({ request, databaseUrl }) => {
      let r = await request("POST", root + "/templates", {
        body: { code: "worker", channel: "sms", body: "Hello {{name}}" },
      });
      assert.equal(r.status, 201);
      r = await request("POST", root + "/messages", {
        body: {
          template: "worker",
          version: 1,
          recipient: "+989000000001",
          variables: { name: "Example" },
          idempotencyKey: "worker-1",
        },
      });
      assert.equal(r.status, 201);
      const job = await r.json();
      const worker = spawn(
        process.execPath,
        ["dist/scripts/notification-worker.js"],
        {
          env: { ...process.env, NODE_ENV: "test", DATABASE_URL: databaseUrl },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      const done = once(worker, "exit");
      let output = "";
      worker.stderr.on("data", (d) => (output += d));
      try {
        let delivered = false;
        for (let i = 0; i < 60; i++) {
          r = await request("GET", root + "/sandbox/inbox/" + job.id);
          if (r.status === 200) {
            assert.equal((await r.json()).body, "Hello Example");
            delivered = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        assert.equal(delivered, true, output);
      } finally {
        worker.kill("SIGTERM");
        const [code] = await done;
        assert.equal(code, 0, output);
      }
    }),
);

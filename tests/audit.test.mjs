import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { service } from "../dist/services/audit/src/index.js";
import { withService } from "./harness.mjs";

const endpoint = "/api/v1/audit";
const event = (overrides = {}) => ({
  eventId: randomUUID(),
  source: "orders",
  action: "request.completed",
  category: "operation",
  severity: "info",
  outcome: "success",
  occurredAt: new Date().toISOString(),
  correlationId: randomUUID(),
  requestId: randomUUID(),
  subject: { type: "order", id: randomUUID() },
  reportedActorId: randomUUID(),
  attributes: { httpMethod: "GET", httpStatus: 200, durationMs: 42 },
  ...overrides,
});
async function json(response, status) {
  const body = await response.text();
  assert.equal(response.status, status, body);
  return JSON.parse(body);
}

test("audit HTTP: immutable ingest, deduplication, safe attributes, tenant isolation, trace, pagination and statistics", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const ingest = (body, token = "tenant-a") =>
      request("POST", endpoint + "/events", { token, body });
    const get = (path, token = "tenant-a") =>
      request("GET", endpoint + path, { token });
    const first = event();
    const concurrent = await Promise.all(
      Array.from({ length: 6 }, () => ingest(first).then((r) => json(r, 200))),
    );
    const initial = concurrent[0].event;
    assert.equal(concurrent.filter((x) => !x.replayed).length, 1);
    assert.ok(concurrent.every((x) => x.event.id === initial.id));
    assert.equal(initial.eventId, first.eventId);
    assert.equal(initial.submittedBy.kind, "machine");
    assert.notEqual(initial.submittedBy.id, first.reportedActorId);
    assert.equal(initial.reportedActorId, first.reportedActorId);
    assert.deepEqual(initial.subject, first.subject);
    assert.equal(initial.payload_digest, undefined);

    const retry = await json(
      await ingest({
        ...first,
        attributes: { durationMs: 42, httpStatus: 200, httpMethod: "GET" },
      }),
      200,
    );
    assert.equal(retry.replayed, true);
    assert.equal(retry.event.id, initial.id);
    assert.equal(
      (await ingest({ ...first, action: "other.action" })).status,
      409,
    );
    const allowed = await json(await get("/events/" + initial.id), 200);
    assert.equal(allowed.id, initial.id);
    const other = await json(await ingest(first, "tenant-b"), 200);
    assert.notEqual(other.event.id, initial.id);
    assert.notEqual(other.event.tenantId, initial.tenantId);
    assert.equal((await get("/events/" + initial.id, "tenant-b")).status, 404);
    assert.equal(
      (await get("/events/" + other.event.id, "tenant-a")).status,
      404,
    );
    assert.equal((await get("/events", "denied")).status, 403);
    assert.equal((await ingest(event(), "denied")).status, 403);
    assert.equal((await get("/events", "unknown")).status, 401);

    // Unknown keys cannot be silently retained; credentials are not audit data.
    for (const body of [
      event({ attributes: { authorization: "Bearer synthetic-secret" } }),
      event({ password: "synthetic-secret" }),
      event({ tenantId: other.event.tenantId }),
      event({ submittedBy: "admin" }),
      event({ occurredAt: new Date(Date.now() + 3600_000).toISOString() }),
      event({ source: "https://example.test?token=synthetic-secret" }),
      event({ subject: { type: "user", id: "user@example.test" } }),
    ]) {
      assert.equal((await ingest(body)).status, 400);
    }
    const second = event({
      correlationId: first.correlationId,
      source: "orders",
      severity: "error",
      outcome: "failure",
      attributes: {
        httpMethod: "POST",
        httpStatus: 500,
        durationMs: 58,
        errorCode: "dependency.failed",
      },
    });
    const third = event({
      source: "identity",
      action: "login.denied",
      category: "authentication",
      severity: "warn",
      outcome: "denied",
      attributes: {},
    });
    const [saved2, saved3] = await Promise.all([
      ingest(second).then((r) => json(r, 200)),
      ingest(third).then((r) => json(r, 200)),
    ]);
    const trace = await json(await get("/traces/" + first.correlationId), 200);
    assert.deepEqual(
      new Set(trace.items.map((x) => x.id)),
      new Set([initial.id, saved2.event.id]),
    );
    const traceB = await json(
      await get("/traces/" + first.correlationId, "tenant-b"),
      200,
    );
    assert.deepEqual(
      traceB.items.map((x) => x.id),
      [other.event.id],
    );
    const requestTrace = await json(
      await get("/requests/" + first.requestId),
      200,
    );
    assert.deepEqual(
      requestTrace.items.map((x) => x.id),
      [initial.id],
    );
    const filtered = await json(
      await get("/events?source=orders&outcome=failure"),
      200,
    );
    assert.deepEqual(
      filtered.items.map((x) => x.id),
      [saved2.event.id],
    );
    const page1 = await json(await get("/events?limit=1"), 200);
    assert.equal(page1.items.length, 1);
    assert.ok(page1.nextCursor);
    const page2 = await json(
      await get("/events?limit=1&cursor=" + page1.nextCursor),
      200,
    );
    const page3 = await json(
      await get("/events?limit=1&cursor=" + page2.nextCursor),
      200,
    );
    assert.equal(page3.nextCursor, null);
    assert.deepEqual(
      new Set([page1, page2, page3].map((p) => p.items[0].id)),
      new Set([initial.id, saved2.event.id, saved3.event.id]),
    );
    for (const path of [
      "/events?limit=101",
      "/events?cursor=abc",
      "/events?tenantId=" + other.event.tenantId,
      "/events?source=" + encodeURIComponent("orders' OR 1=1"),
      "/traces/not-a-uuid",
      "/stats?from=2020-01-01T00:00:00Z&to=2021-01-01T00:00:00Z",
    ]) {
      assert.equal((await get(path)).status, 400, path);
    }
    const to = encodeURIComponent(new Date(Date.now() + 1000).toISOString());
    const stats = await json(await get("/stats?to=" + to), 200);
    assert.equal(
      stats.groups.reduce((n, x) => n + x.count, 0),
      3,
    );
    assert.deepEqual(stats.operations, {
      count: 2,
      failures: 1,
      measuredCount: 2,
      averageDurationMs: 50,
    });
    const statsB = await json(await get("/stats?to=" + to, "tenant-b"), 200);
    assert.deepEqual(statsB.operations, {
      count: 1,
      failures: 0,
      measuredCount: 1,
      averageDurationMs: 42,
    });
    const statsIdentity = await json(
      await get("/stats?source=identity&to=" + to),
      200,
    );
    assert.equal(statsIdentity.operations.count, 0);
    assert.equal(statsIdentity.operations.averageDurationMs, null);
    assert.equal(
      (
        await request("DELETE", endpoint + "/events/" + initial.id, {
          token: "tenant-a",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await request("PATCH", endpoint + "/events/" + initial.id, {
          token: "tenant-a",
          body: { severity: "critical" },
        })
      ).status,
      404,
    );
    // Accidental writes are rejected at the DB boundary too, not just HTTP.
    await assert.rejects(
      db.query("UPDATE audit_events SET severity=$1 WHERE id=$2", [
        "critical",
        initial.id,
      ]),
      /append-only/,
    );
    await assert.rejects(
      db.query("DELETE FROM audit_events WHERE id=$1", [initial.id]),
      /append-only/,
    );
    await assert.rejects(db.query("TRUNCATE audit_events"), /append-only/);
    const rows = await db.query(
      "SELECT count(*)::text AS count FROM audit_events",
    );
    assert.equal(Number(rows[0].count), 4);
    // Real user-vs-machine actor shape from central profile adapter, including
    // two users of one application whose supplied event IDs may coincide.
    const userEvent = event();
    const u1 = await json(await ingest(userEvent, "user-a"), 200);
    const u2 = await json(await ingest(userEvent, "user-a2"), 200);
    assert.equal(u1.event.submittedBy.kind, "user");
    assert.equal(
      u1.event.submittedBy.id,
      "10000000-0000-4000-8000-000000000001",
    );
    assert.notEqual(u1.event.submittedBy.id, userEvent.reportedActorId);
    assert.notEqual(u1.event.id, u2.event.id);
    assert.equal(
      (await json(await ingest(userEvent, "user-a"), 200)).replayed,
      true,
    );
    const machine2 = await json(await ingest(first, "tenant-a2"), 200);
    assert.notEqual(machine2.event.id, initial.id);
    assert.equal(
      (
        await request("GET", endpoint + "/events", {
          token: "tenant-a",
          headers: { "x-imbria-resource": "audit-b" },
        })
      ).status,
      403,
    );
    deny("tenant-a", "audit.read");
    assert.equal((await get("/events")).status, 403);
    setIdentityDown(true);
    assert.equal((await get("/events", "tenant-b")).status, 503);
    assert.equal((await ingest(event(), "tenant-b")).status, 503);
    setIdentityDown(false);
    assert.equal((await get("/events", "tenant-b")).status, 200);
  });
});

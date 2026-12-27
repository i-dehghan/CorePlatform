import test from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/ticketing/src/index.js";
import { withService, ORG_A } from "./harness.mjs";

const root = "/api/v1/ticketing";
const owner = "user-a";
const payload = (key = "ticket-request-01") => ({
  idempotencyKey: key,
  title: "Unable to open invoice",
  message: "Please help resolve this issue.",
  category: "billing",
  priority: "urgent",
});

async function response(r, status) {
  const raw = await r.text();
  assert.equal(r.status, status, raw);
  return raw ? JSON.parse(raw) : null;
}

test("Ticketing HTTP: ownership, tenant isolation, concurrent idempotency, support queue, lifecycle, history and live permission checks", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const call = (method, path, token, body) =>
      request(method, root + path, { token, body });
    await response(await call("POST", "/tickets", "unknown", payload()), 401);
    await response(await call("POST", "/tickets", "denied", payload()), 403);
    await response(
      await call("POST", "/tickets", owner, {
        ...payload(),
        ownerId: "imposter",
      }),
      400,
    );
    await response(
      await call("POST", "/tickets", owner, {
        ...payload(),
        priority: "critical",
      }),
      400,
    );

    const creates = await Promise.all(
      Array.from({ length: 5 }, () =>
        call("POST", "/tickets", owner, payload()).then((r) =>
          response(r, 201),
        ),
      ),
    );
    assert.equal(new Set(creates.map((x) => x.ticket.id)).size, 1);
    assert.equal(creates.filter((x) => !x.duplicate).length, 1);
    const t = creates[0].ticket;
    assert.equal(t.owner.kind, "user");
    assert.equal(t.owner.id, "10000000-0000-4000-8000-000000000001");
    assert.equal(t.status, "open");
    assert.equal(t.version, 1);
    const slaMs = Date.parse(t.dueAt) - Date.parse(t.createdAt);
    assert.ok(slaMs >= 3_599_000 && slaMs <= 3_601_000);
    const ticket = "/tickets/" + t.id;
    const support = "/support" + ticket;

    await response(
      await call("POST", "/tickets", owner, {
        ...payload(),
        title: "Changed request",
      }),
      409,
    );
    await response(await call("GET", ticket, "user-a2"), 404);
    await response(await call("GET", ticket + "/history", "user-a2"), 404);
    await response(
      await call("POST", ticket + "/replies", "user-a2", {
        idempotencyKey: "sneaky-reply",
        message: "Not my ticket",
      }),
      404,
    );
    await response(await call("GET", ticket, "user-b"), 404);
    await response(await call("GET", support, "tenant-b"), 404);
    await response(await call("GET", support, owner), 403);
    await response(
      await request("GET", root + ticket, {
        token: owner,
        headers: { "x-imbria-resource": "ticketing-b" },
      }),
      403,
    );

    const machine = await response(
      await call("POST", "/tickets", "tenant-a", payload("machine-ticket-01")),
      201,
    );
    assert.equal(machine.ticket.owner.id, "machine-a");
    await response(
      await call("GET", "/tickets/" + machine.ticket.id, "tenant-a2"),
      404,
    );
    const machine2 = await response(
      await call("POST", "/tickets", "tenant-a2", payload("machine-ticket-01")),
      201,
    );
    assert.notEqual(machine.ticket.id, machine2.ticket.id);
    const otherOwner = await response(
      await call("POST", "/tickets", "user-a2", payload()),
      201,
    );
    assert.notEqual(otherOwner.ticket.id, t.id);
    const onlyOwner = await response(await call("GET", "/tickets", owner), 200);
    assert.deepEqual(
      onlyOwner.items.map((x) => x.id),
      [t.id],
    );
    assert.deepEqual(
      (await response(await call("GET", "/support/tickets", "tenant-b"), 200))
        .items,
      [],
    );

    const initialHistory = await response(
      await call("GET", ticket + "/history", owner),
      200,
    );
    assert.equal(initialHistory.items.length, 1);
    assert.equal(initialHistory.items[0].type, "created");
    assert.equal(initialHistory.items[0].data.message, payload().message);
    const queue = await response(
      await call(
        "GET",
        "/support/tickets?status=open&priority=urgent&assignee=unassigned&limit=1",
        "tenant-a",
      ),
      200,
    );
    assert.equal(queue.items.length, 1);
    assert.ok(queue.nextCursor);
    const next = await response(
      await call(
        "GET",
        "/support/tickets?status=open&priority=urgent&assignee=unassigned&limit=1&after=" +
          queue.nextCursor,
        "tenant-a",
      ),
      200,
    );
    assert.equal(next.items.length, 1);
    assert.notEqual(queue.items[0].id, next.items[0].id);
    await response(
      await call(
        "GET",
        "/support/tickets?after=9223372036854775808",
        "tenant-a",
      ),
      400,
    );
    await response(await call("GET", "/tickets?assignee=mine", owner), 400);

    // Exclusively claim an unassigned ticket. Both agents see the same version.
    const claims = await Promise.all(
      ["tenant-a", "tenant-a2"].map(async (token) => ({
        token,
        r: await call("POST", support + "/claim", token, { version: 1 }),
      })),
    );
    assert.deepEqual(claims.map((x) => x.r.status).sort(), [200, 409]);
    const winner = claims.find((x) => x.r.status === 200).token;
    const loser = claims.find((x) => x.r.status === 409).token;
    let current = await response(claims.find((x) => x.token === winner).r, 200);
    await response(claims.find((x) => x.token === loser).r, 409);
    assert.equal(current.status, "in_progress");
    assert.equal(
      current.assignee.id,
      winner === "tenant-a" ? "machine-a" : "machine-a2",
    );
    assert.equal(current.version, 2);
    await response(
      await call("POST", support + "/release", loser, {
        version: current.version,
      }),
      403,
    );
    await response(
      await call("POST", support + "/replies", loser, {
        idempotencyKey: "agent-reply-01",
        message: "Not assigned",
      }),
      403,
    );
    await response(
      await call("POST", support + "/status", loser, {
        version: current.version,
        status: "resolved",
      }),
      403,
    );
    await response(
      await call("POST", support + "/status", winner, {
        version: 1,
        status: "resolved",
      }),
      409,
    );
    await response(
      await call("POST", ticket + "/close", owner, {
        version: current.version,
      }),
      409,
    );

    const mine = await response(
      await call("GET", "/support/tickets?assignee=mine", winner),
      200,
    );
    assert.ok(mine.items.some((x) => x.id === t.id));
    const reply = {
      idempotencyKey: "agent-reply-01",
      message: "Please confirm invoice number.",
    };
    const replies = await Promise.all(
      Array.from({ length: 3 }, () =>
        call("POST", support + "/replies", winner, reply).then((r) =>
          response(r, 201),
        ),
      ),
    );
    assert.equal(new Set(replies.map((x) => x.event.id)).size, 1);
    assert.equal(replies.filter((x) => !x.duplicate).length, 1);
    current = replies[0].ticket;
    await response(
      await call("POST", support + "/replies", winner, {
        ...reply,
        message: "Changed",
      }),
      409,
    );
    current = await response(
      await call("POST", support + "/status", winner, {
        version: current.version,
        status: "waiting_customer",
      }),
      200,
    );
    assert.equal(current.status, "waiting_customer");
    const customerReply = await response(
      await call("POST", ticket + "/replies", owner, {
        idempotencyKey: "customer-reply-01",
        message: "INV-100",
      }),
      201,
    );
    assert.equal(customerReply.ticket.status, "in_progress");
    current = await response(
      await call("POST", support + "/status", winner, {
        version: customerReply.ticket.version,
        status: "resolved",
      }),
      200,
    );

    await response(
      await call("POST", ticket + "/replies", owner, {
        idempotencyKey: "new-reply-01",
        message: "Still broken",
      }),
      409,
    );
    current = await response(
      await call("POST", ticket + "/reopen", owner, {
        version: current.version,
      }),
      200,
    );
    assert.equal(current.status, "open");
    assert.equal(current.assignee, null);
    current = await response(
      await call("POST", support + "/claim", loser, {
        version: current.version,
      }),
      200,
    );
    current = await response(
      await call("POST", support + "/force-release", winner, {
        version: current.version,
      }),
      200,
    );
    assert.equal(current.assignee, null);
    current = await response(
      await call("POST", support + "/claim", winner, {
        version: current.version,
      }),
      200,
    );
    current = await response(
      await call("POST", support + "/status", winner, {
        version: current.version,
        status: "resolved",
      }),
      200,
    );
    current = await response(
      await call("POST", ticket + "/close", owner, {
        version: current.version,
      }),
      200,
    );
    assert.equal(current.status, "closed");
    await response(
      await call("POST", ticket + "/reopen", owner, {
        version: current.version,
      }),
      409,
    );

    await db.query(
      "UPDATE tickets SET due_at=now()-interval '5 minutes' WHERE organization_id=$1 AND id=$2",
      [ORG_A, machine.ticket.id],
    );
    const overdue = await response(
      await call("GET", "/support/tickets?overdue=true", "tenant-a"),
      200,
    );
    assert.deepEqual(
      overdue.items.map((x) => x.id),
      [machine.ticket.id],
    );

    const eventTypes = [];
    let after;
    do {
      const events = await response(
        await call(
          "GET",
          ticket + "/history?limit=2" + (after ? "&after=" + after : ""),
          owner,
        ),
        200,
      );
      eventTypes.push(...events.items.map((x) => x.type));
      after = events.nextCursor;
    } while (after);
    assert.deepEqual(eventTypes, [
      "created",
      "assigned",
      "reply",
      "status_changed",
      "reply",
      "status_changed",
      "status_changed",
      "assigned",
      "released",
      "assigned",
      "status_changed",
      "status_changed",
    ]);

    deny("user-a", "ticketing.read");
    await response(await call("GET", ticket, owner), 403);
    setIdentityDown(true);
    await response(await call("GET", support, "tenant-a"), 503);
    setIdentityDown(false);
    await response(await call("GET", support, "tenant-a"), 200);
  });
});

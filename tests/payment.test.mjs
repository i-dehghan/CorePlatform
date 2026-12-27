import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/payment/src/index.js";
import { withService } from "./harness.mjs";

test("payment intents: exact amounts, tenant isolation, replay-safe immutable sandbox settlements", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const path = "/api/v1/payment/intents";
    const body = {
      idempotencyKey: "order-1",
      amount: "999999999999999",
      currency: "IRR",
      reference: "invoice-1",
    };
    const send = (b = body, token = "tenant-a") =>
      request("POST", path, { token, body: b });
    for (const invalid of [
      { ...body, amount: 10 },
      { ...body, amount: "1.01" },
      { ...body, amount: "0" },
      { ...body, amount: "01" },
      { ...body, amount: "1000000000000000" },
      { ...body, currency: "ZZZ" },
      { ...body, organizationId: "foreign" },
    ]) {
      assert.equal((await send(invalid)).status, 400);
    }
    assert.equal((await send(body, "unknown")).status, 401);
    assert.equal((await send(body, "denied")).status, 403);
    const attempts = await Promise.all([send(), send()]);
    for (const r of attempts) assert.equal(r.status, 201);
    const [a, retry] = await Promise.all(attempts.map((r) => r.json()));
    assert.equal(a.id, retry.id);
    assert.equal(a.amount, body.amount);
    assert.equal(a.status, "pending");
    assert.equal(a.mode, "sandbox");
    assert.equal((await send({ ...body, amount: "100" })).status, 409);
    assert.equal((await send(body, "tenant-a2")).status, 409);
    const bResponse = await send(body, "tenant-b");
    assert.equal(bResponse.status, 201);
    const b = await bResponse.json();
    assert.notEqual(a.id, b.id);
    assert.equal(
      (await request("GET", `${path}/${a.id}`, { token: "tenant-b" })).status,
      404,
    );
    assert.equal(
      (
        await request("GET", `${path}/${a.id}`, {
          token: "tenant-b",
          headers: { "x-imbria-resource": "payment-a" },
        })
      ).status,
      403,
    );
    const settlement = `${path}/${a.id}/sandbox-settlement`;
    const terminal = { idempotencyKey: "settle-1", outcome: "succeeded" };
    assert.equal(
      (await request("POST", settlement, { token: "tenant-b", body: terminal }))
        .status,
      404,
    );
    deny("tenant-a2", "payment.sandbox.settle");
    assert.equal(
      (
        await request("POST", settlement, {
          token: "tenant-a2",
          body: terminal,
        })
      ).status,
      403,
    );
    const settle = (endpoint, body) => request("POST", endpoint, { body });
    const concurrent = await Promise.all([
      settle(settlement, terminal),
      settle(settlement, terminal),
    ]);
    for (const r of concurrent) assert.equal(r.status, 201);
    const [s, sRetry] = await Promise.all(concurrent.map((r) => r.json()));
    assert.equal(s.settlementId, sRetry.settlementId);
    assert.equal(s.status, "succeeded");
    assert.equal(
      (await settle(settlement, { ...terminal, outcome: "failed" })).status,
      409,
    );
    assert.equal(
      (
        await settle(settlement, {
          ...terminal,
          idempotencyKey: "other-settle",
        })
      ).status,
      409,
    );
    const get = await request("GET", `${path}/${a.id}`);
    assert.equal(get.status, 200);
    assert.equal((await get.json()).settlementId, s.settlementId);
    const replay = await send();
    assert.equal((await replay.json()).status, "succeeded");
    const next = await (
      await send({ ...body, idempotencyKey: "order-2" })
    ).json();
    assert.equal(
      (await settle(`${path}/${next.id}/sandbox-settlement`, terminal)).status,
      409,
    );
    const failed = await settle(`${path}/${next.id}/sandbox-settlement`, {
      idempotencyKey: "settle-2",
      outcome: "failed",
    });
    assert.equal(failed.status, 201);
    assert.equal((await failed.json()).status, "failed");
    const third = await (
      await send({ ...body, idempotencyKey: "order-3" })
    ).json();
    const race = await Promise.all([
      settle(`${path}/${third.id}/sandbox-settlement`, {
        idempotencyKey: "race-a",
        outcome: "succeeded",
      }),
      settle(`${path}/${third.id}/sandbox-settlement`, {
        idempotencyKey: "race-b",
        outcome: "failed",
      }),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
    const count = await db.query(
      "SELECT count(*)::text AS count FROM payment_settlements",
    );
    assert.equal(count[0].count, "3");
    const list = await (await request("GET", `${path}?limit=1`)).json();
    assert.equal(list.items.length, 1);
    assert.ok(list.nextCursor);
    const page = await (
      await request("GET", `${path}?limit=1&after=${list.nextCursor}`)
    ).json();
    assert.equal(page.items.length, 1);
    assert.notEqual(page.items[0].id, list.items[0].id);
    const foreignList = await (
      await request("GET", path, { token: "tenant-b" })
    ).json();
    assert.deepEqual(
      foreignList.items.map((x) => x.id),
      [b.id],
    );
    // Distinct users sharing the same application are different idempotency actors.
    const userInput = { ...body, idempotencyKey: "user-order" };
    assert.equal((await send(userInput, "user-a")).status, 201);
    assert.equal((await send(userInput, "user-a2")).status, 409);
    setIdentityDown(true);
    assert.equal((await request("GET", path)).status, 503);
  });
});

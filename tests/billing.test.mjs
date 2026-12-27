import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/billing/src/index.js";
import { withService } from "./harness.mjs";

const DAY = 86400000;
test("billing plans, non-overlapping subscriptions, invoice snapshots, atomic quotas and isolation", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const root = "/api/v1/billing";
    const planBody = {
      code: "starter",
      version: 1,
      name: "Starter",
      price: "900000000000001",
      currency: "IRR",
      periodDays: 30,
      quotas: { calls: "100", files: "0" },
    };
    const makePlan = (body = planBody, token = "tenant-a") =>
      request("POST", `${root}/plans`, { body, token });
    for (const invalid of [
      { ...planBody, price: 1 },
      { ...planBody, price: "1.23" },
      { ...planBody, currency: "ZZZ" },
      { ...planBody, periodDays: 0 },
      { ...planBody, quotas: { calls: -1 } },
      { ...planBody, quotas: {} },
      { ...planBody, organizationId: "foreign" },
    ])
      assert.equal((await makePlan(invalid)).status, 400);
    assert.equal((await makePlan(planBody, "denied")).status, 403);
    const planResponse = await makePlan();
    assert.equal(planResponse.status, 201);
    const plan = await planResponse.json();
    assert.equal(plan.price, planBody.price);
    const planReplay = await makePlan({
      ...planBody,
      quotas: { files: "0", calls: "100" },
    });
    assert.equal(planReplay.status, 201);
    assert.equal((await planReplay.json()).id, plan.id);
    assert.equal((await makePlan({ ...planBody, price: "10" })).status, 409);
    assert.equal((await makePlan(planBody, "tenant-a2")).status, 409);
    const revision = await makePlan({ ...planBody, version: 2, price: "100" });
    assert.equal(revision.status, 201);
    assert.notEqual((await revision.json()).id, plan.id);
    const bPlan = await makePlan(planBody, "tenant-b");
    assert.equal(bPlan.status, 201);
    assert.equal(
      (await request("GET", `${root}/plans/${plan.id}`, { token: "tenant-b" }))
        .status,
      404,
    );
    const start = new Date(Date.now() - DAY).toISOString();
    const subBody = {
      idempotencyKey: "sub-one",
      customerRef: "customer-one",
      planId: plan.id,
      startsAt: start,
    };
    const subscribe = (body = subBody, token = "tenant-a") =>
      request("POST", `${root}/subscriptions`, { body, token });
    assert.equal((await subscribe(subBody, "tenant-b")).status, 404);
    assert.equal(
      (await subscribe({ ...subBody, startsAt: "not-a-date" })).status,
      400,
    );
    const subAttempts = await Promise.all([subscribe(), subscribe()]);
    for (const r of subAttempts) assert.equal(r.status, 201);
    const [created, repeat] = await Promise.all(
      subAttempts.map((r) => r.json()),
    );
    const { subscription: sub, invoice } = created;
    assert.equal(repeat.subscription.id, sub.id);
    assert.equal(repeat.invoice.id, invoice.id);
    assert.equal(invoice.amount, planBody.price);
    assert.equal(invoice.status, "issued");
    assert.equal(invoice.paymentVerified, false);
    assert.equal(sub.entitlement, "payment_pending");
    assert.equal(
      (await subscribe({ ...subBody, idempotencyKey: "overlap" })).status,
      409,
    );
    assert.equal(
      (await subscribe({ ...subBody, customerRef: "another" })).status,
      409,
    );
    assert.equal(
      (
        await request("POST", `${root}/subscriptions/${sub.id}/usage`, {
          body: { idempotencyKey: "unpaid", metric: "calls", quantity: "1" },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request("GET", `${root}/subscriptions/${sub.id}`, {
          token: "tenant-b",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await request("GET", `${root}/invoices/${invoice.id}`, {
          token: "tenant-b",
        })
      ).status,
      404,
    );
    const adjacent = await subscribe({
      ...subBody,
      idempotencyKey: "next-period",
      startsAt: sub.endsAt,
    });
    assert.equal(adjacent.status, 201);
    assert.equal(
      (
        await request("POST", `${root}/invoices/${invoice.id}/pay`, {
          body: { paid: true },
        })
      ).status,
      404,
    );
    assert.equal(
      (await request("GET", `${root}/invoices/${invoice.id}`)).status,
      200,
    );
    // Competing schedules for an unrelated customer must serialize even when they use different keys.
    const competing = await Promise.all([
      subscribe({
        ...subBody,
        idempotencyKey: "comp-a",
        customerRef: "competing",
      }),
      subscribe({
        ...subBody,
        idempotencyKey: "comp-b",
        customerRef: "competing",
      }),
    ]);
    assert.deepEqual(competing.map((r) => r.status).sort(), [201, 409]);
    const freeResponse = await makePlan({
      ...planBody,
      code: "free",
      price: "0",
    });
    assert.equal(freeResponse.status, 201);
    const freePlan = await freeResponse.json();
    const freeR = await subscribe({
      ...subBody,
      idempotencyKey: "free-sub",
      customerRef: "free-customer",
      planId: freePlan.id,
    });
    assert.equal(freeR.status, 201);
    const free = (await freeR.json()).subscription;
    assert.equal(free.entitlement, "free");
    const usagePath = `${root}/subscriptions/${free.id}/usage`;
    const consume = (body, token = "tenant-a") =>
      request("POST", usagePath, { body, token });
    const consumeBody = {
      idempotencyKey: "usage-one",
      metric: "calls",
      quantity: "60",
    };
    assert.equal((await consume({ ...consumeBody, quantity: 1 })).status, 400);
    assert.equal(
      (await consume({ ...consumeBody, metric: "missing" })).status,
      409,
    );
    assert.equal(
      (await consume({ ...consumeBody, metric: "files" })).status,
      409,
    );
    assert.equal((await consume(consumeBody, "tenant-b")).status, 404);
    deny("tenant-a2", "billing.usage.write");
    assert.equal((await consume(consumeBody, "tenant-a2")).status, 403);
    const usageAttempts = await Promise.all([
      consume(consumeBody),
      consume(consumeBody),
    ]);
    for (const r of usageAttempts) assert.equal(r.status, 201);
    const [u, uRetry] = await Promise.all(usageAttempts.map((r) => r.json()));
    assert.equal(u.id, uRetry.id);
    assert.equal(
      (await consume({ ...consumeBody, quantity: "61" })).status,
      409,
    );
    const quotaRace = await Promise.all([
      consume({ ...consumeBody, idempotencyKey: "race-a", quantity: "40" }),
      consume({ ...consumeBody, idempotencyKey: "race-b", quantity: "40" }),
    ]);
    assert.deepEqual(quotaRace.map((r) => r.status).sort(), [201, 409]);
    const summary = await (await request("GET", usagePath)).json();
    assert.deepEqual(
      summary.items.find((x) => x.metric === "calls"),
      { metric: "calls", quota: "100", used: "100", remaining: "0" },
    );
    assert.equal(
      (await request("GET", usagePath, { token: "tenant-b" })).status,
      404,
    );
    const late = await subscribe({
      ...subBody,
      idempotencyKey: "late-sub",
      customerRef: "late",
      planId: freePlan.id,
      startsAt: new Date(Date.now() - 40 * DAY).toISOString(),
    });
    assert.equal(late.status, 201);
    const lateId = (await late.json()).subscription.id;
    assert.equal(
      (
        await request("POST", `${root}/subscriptions/${lateId}/usage`, {
          body: { ...consumeBody, idempotencyKey: "expired" },
        })
      ).status,
      409,
    );
    const future = await subscribe({
      ...subBody,
      idempotencyKey: "future-sub",
      customerRef: "future",
      planId: freePlan.id,
      startsAt: new Date(Date.now() + DAY).toISOString(),
    });
    assert.equal(future.status, 201);
    const futureId = (await future.json()).subscription.id;
    assert.equal(
      (
        await request("POST", `${root}/subscriptions/${futureId}/usage`, {
          body: { ...consumeBody, idempotencyKey: "future" },
        })
      ).status,
      409,
    );
    const ledgers = await db.query(
      "SELECT count(*)::text AS count FROM billing_usage",
    );
    assert.equal(ledgers[0].count, "2");
    const invoiceCount = await db.query(
      "SELECT count(*)::text AS count FROM billing_invoices",
    );
    const subscriptionCount = await db.query(
      "SELECT count(*)::text AS count FROM billing_subscriptions",
    );
    assert.equal(invoiceCount[0].count, subscriptionCount[0].count);
    const firstPage = await (
      await request("GET", `${root}/invoices?limit=1`)
    ).json();
    assert.equal(firstPage.items.length, 1);
    assert.ok(firstPage.nextCursor);
    const secondPage = await (
      await request(
        "GET",
        `${root}/invoices?limit=1&after=${firstPage.nextCursor}`,
      )
    ).json();
    assert.equal(secondPage.items.length, 1);
    assert.notEqual(firstPage.items[0].id, secondPage.items[0].id);
    const foreignList = await (
      await request("GET", `${root}/invoices`, { token: "tenant-b" })
    ).json();
    assert.deepEqual(foreignList.items, []);
    setIdentityDown(true);
    assert.equal((await request("GET", `${root}/invoices`)).status, 503);
  });
});

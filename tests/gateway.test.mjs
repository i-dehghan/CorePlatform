import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { service } from "../dist/services/gateway/src/index.js";
import { withService } from "./harness.mjs";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const root = "/api/v1/gateway";

test("gateway: versioned tenant route registry, safe JSON proxy and atomic rate window", async () => {
  const received = [];
  const upstream = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received.push({
      url: req.url,
      method: req.method,
      headers: req.headers,
      body: Buffer.concat(chunks).toString(),
    });
    if (req.url === "/redirect") {
      res
        .writeHead(302, {
          location: "/secret",
          "set-cookie": "upstream=secret",
        })
        .end();
      return;
    }
    if (req.url === "/slow") {
      await new Promise((r) => setTimeout(r, 200));
      if (res.destroyed) return;
    }
    if (req.url === "/oversized") {
      res.setHeader("content-type", "application/json");
      res.write('{"data":"');
      res.end("a".repeat(270 * 1024) + '"}');
      return;
    }
    if (req.url === "/html") {
      res
        .writeHead(200, { "content-type": "text/html" })
        .end("<script>secret()</script>");
      return;
    }
    res.writeHead(200, {
      "content-type": "application/json",
      "set-cookie": "upstream=secret",
      "x-internal-secret": "not-forwarded",
    });
    res.end(
      JSON.stringify({
        ok: true,
        path: req.url,
        method: req.method,
        body: chunks.length
          ? JSON.parse(Buffer.concat(chunks).toString())
          : null,
      }),
    );
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const origin = `http://127.0.0.1:${upstream.address().port}`;
  const previous = process.env.GATEWAY_UPSTREAMS;
  process.env.GATEWAY_UPSTREAMS = JSON.stringify({
    catalog: {
      url: origin + "/catalog",
      organizations: [A, B],
      methods: ["GET", "POST"],
      queryKeys: ["page"],
    },
    private: { url: origin + "/private", organizations: [A], methods: ["GET"] },
    redirect: {
      url: origin + "/redirect",
      organizations: [A],
      methods: ["GET"],
    },
    slow: {
      url: origin + "/slow",
      organizations: [A],
      methods: ["GET"],
      timeoutMs: 75,
    },
    oversized: {
      url: origin + "/oversized",
      organizations: [A],
      methods: ["GET"],
    },
    html: { url: origin + "/html", organizations: [A], methods: ["GET"] },
  });
  try {
    await withService(service, async ({ request, db }) => {
      const call = (verb, path, options = {}) =>
        request(verb, root + path, { token: "tenant-a", ...options });
      const route = (key, extra = {}) => ({
        key,
        version: 1,
        upstream: "catalog",
        method: "GET",
        requestsPerMinute: 20,
        ...extra,
      });
      const assertStatus = async (p, status) => {
        const r = await p;
        assert.equal(
          r.status,
          status,
          `${r.status}: ${await r.clone().text()}`,
        );
        return r;
      };
      const create = (key, extra = {}, token = "tenant-a") =>
        call("POST", "/routes", { token, body: route(key, extra) });
      await assertStatus(call("GET", "/routes", { token: "unknown" }), 401);
      await assertStatus(create("forbidden", {}, "denied"), 403);
      await assertStatus(
        create("private", { upstream: "private" }, "tenant-b"),
        403,
      );
      await assertStatus(
        create("untrusted", { upstream: "unregistered" }),
        403,
      );
      await assertStatus(
        create("unknown", { upstream: "http://127.0.0.1" }),
        400,
      );
      await assertStatus(create("wrong-method", { method: "PUT" }), 403);
      await assertStatus(create("products", { organizationId: B }), 400);
      const created = await (
        await assertStatus(create("products"), 201)
      ).json();
      assert.equal(created.revision, 1);
      await assertStatus(create("products"), 409);
      await assertStatus(
        create("products", { version: 2, method: "POST" }),
        201,
      );
      await assertStatus(
        call("GET", "/routes/products/1", { token: "tenant-b" }),
        404,
      );
      await assertStatus(
        call("PATCH", "/routes/products/1", {
          token: "tenant-b",
          body: { revision: 1, enabled: false },
        }),
        404,
      );
      await assertStatus(
        call("GET", "/proxy/products/1", { token: "tenant-b" }),
        404,
      );
      const list = await (
        await assertStatus(call("GET", "/routes?limit=1"), 200)
      ).json();
      assert.equal(list.items.length, 1);
      assert.equal(list.nextOffset, 1);
      const listB = await (
        await assertStatus(call("GET", "/routes", { token: "tenant-b" }), 200)
      ).json();
      assert.deepEqual(listB.items, []);
      const ok = await assertStatus(
        call("GET", "/proxy/products/1?page=2", {
          headers: {
            cookie: "secret=token",
            "x-imbria-tenant": B,
            "x-forwarded-host": "evil.invalid",
            "x-internal-secret": "should-not-leak",
            "x-request-id": "client-value",
          },
        }),
        200,
      );
      assert.deepEqual(await ok.json(), {
        ok: true,
        path: "/catalog?page=2",
        method: "GET",
        body: null,
      });
      assert.equal(ok.headers.get("set-cookie"), null);
      assert.equal(ok.headers.get("x-internal-secret"), null);
      const first = received.at(-1);
      for (const header of [
        "authorization",
        "cookie",
        "x-imbria-tenant",
        "x-forwarded-host",
        "x-internal-secret",
      ])
        assert.equal(first.headers[header], undefined, header);
      assert.notEqual(first.headers["x-request-id"], "client-value");
      assert.equal(
        first.headers["x-request-id"],
        ok.headers.get("x-request-id"),
      );
      await assertStatus(
        call("GET", "/proxy/products/1", { token: "denied" }),
        403,
      );
      const before = received.length;
      await assertStatus(
        call("POST", "/proxy/products/1", { body: { x: 1 } }),
        405,
      );
      await assertStatus(
        call("GET", "/proxy/products/1?url=https://evil.invalid"),
        400,
      );
      await assertStatus(call("GET", "/proxy/products/1?page=1&page=2"), 400);
      assert.equal(received.length, before);
      const posted = await (
        await assertStatus(
          call("POST", "/proxy/products/2", { body: { quantity: 2 } }),
          200,
        )
      ).json();
      assert.deepEqual(posted.body, { quantity: 2 });
      await assertStatus(
        call("POST", "/proxy/products/2", {
          body: { data: "a".repeat(270 * 1024) },
        }),
        413,
      );
      const updated = await (
        await assertStatus(
          call("PATCH", "/routes/products/1", {
            body: { revision: 1, requestsPerMinute: 100 },
          }),
          200,
        )
      ).json();
      assert.equal(updated.revision, 2);
      assert.equal(updated.requestsPerMinute, 100);
      await assertStatus(
        call("PATCH", "/routes/products/1", {
          body: { revision: 1, enabled: false },
        }),
        409,
      );
      await assertStatus(call("DELETE", "/routes/products/1?revision=2"), 200);
      await assertStatus(call("GET", "/proxy/products/1"), 404);
      await assertStatus(create("products", {}, "tenant-b"), 201);
      await assertStatus(
        call("GET", "/proxy/products/1", { token: "tenant-b" }),
        200,
      );
      for (const upstreamKey of ["redirect", "slow", "oversized", "html"])
        await assertStatus(create(upstreamKey, { upstream: upstreamKey }), 201);
      await assertStatus(call("GET", "/proxy/redirect/1"), 502);
      await assertStatus(call("GET", "/proxy/slow/1"), 504);
      await assertStatus(call("GET", "/proxy/oversized/1"), 502);
      await assertStatus(call("GET", "/proxy/html/1"), 502);
      assert.ok(
        !received.some((x) => x.url === "/secret"),
        "redirect must not be followed",
      );
      await assertStatus(create("rate", { requestsPerMinute: 2 }), 201);
      const countBefore = received.length;
      const results = await Promise.all(
        Array.from({ length: 6 }, () => call("GET", "/proxy/rate/1")),
      );
      assert.equal(results.filter((x) => x.status === 200).length, 2);
      assert.equal(results.filter((x) => x.status === 429).length, 4);
      for (const r of results.filter((x) => x.status === 429))
        assert.equal(r.headers.get("retry-after"), "60");
      assert.equal(received.length - countBefore, 2);
      // Roll the test fixture's window backward without sleeping for a minute.
      await db.query(
        "UPDATE gateway_rate_windows SET window_start=window_start-interval '1 minute' WHERE organization_id=$1 AND route_key=$2",
        [A, "rate"],
      );
      await assertStatus(call("GET", "/proxy/rate/1"), 200);
      await assertStatus(
        create("rate", { requestsPerMinute: 2 }, "tenant-b"),
        201,
      );
      await assertStatus(
        call("GET", "/proxy/rate/1", { token: "tenant-b" }),
        200,
      );
    });
  } finally {
    if (previous === undefined) delete process.env.GATEWAY_UPSTREAMS;
    else process.env.GATEWAY_UPSTREAMS = previous;
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
  }
});

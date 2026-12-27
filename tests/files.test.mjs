import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { withService } from "./harness.mjs";
import { service } from "../dist/services/files/src/index.js";

const root = "/api/v1/files";
const body = (key, bytes = Buffer.from("Hello فایل"), overrides = {}) => ({
  filename: "فایل نمونه.txt",
  contentType: "text/plain",
  base64: bytes.toString("base64"),
  idempotencyKey: key,
  ...overrides,
});

test("file service: binary delivery, tenant isolation, validation, grants, quota and replay", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const call = (method, path = root, data = undefined, token = "tenant-a") =>
      request(method, path, {
        token,
        ...(data === undefined ? {} : { body: data }),
      });
    async function check(method, path, input, token, status) {
      const response = await call(method, path, input, token);
      assert.equal(response.status, status, await response.clone().text());
      return response;
    }
    const original = Buffer.from("Hello فایل");
    await check("POST", root, body("first"), "unknown", 401);
    await check("POST", root, body("first"), "denied", 403);
    const created = await (
      await check("POST", root, body("first", original), "tenant-a", 201)
    ).json();
    assert.equal(created.filename, "فایل نمونه.txt");
    assert.equal(created.size, original.length);
    assert.equal(
      created.sha256,
      createHash("sha256").update(original).digest("hex"),
    );
    assert.equal(created.contentType, "text/plain");
    assert.equal("content" in created || "base64" in created, false);

    const retry = await (
      await check("POST", root, body("first", original), "tenant-a", 201)
    ).json();
    assert.equal(retry.id, created.id);
    await check(
      "POST",
      root,
      body("first", Buffer.from("changed")),
      "tenant-a",
      409,
    );
    const sameKeyOtherTenant = await (
      await check("POST", root, body("first"), "tenant-b", 201)
    ).json();
    assert.notEqual(sameKeyOtherTenant.id, created.id);
    const userFileA = await (
      await check("POST", root, body("user-retry"), "user-a", 201)
    ).json();
    const userFileB = await (
      await check("POST", root, body("user-retry"), "user-a2", 201)
    ).json();
    assert.notEqual(
      userFileA.id,
      userFileB.id,
      "distinct user subject IDs must not collide on a shared client",
    );

    const listing = await (
      await check("GET", root + "?limit=1&offset=0", undefined, "tenant-b", 200)
    ).json();
    assert.deepEqual(
      listing.items.map((file) => file.id),
      [sameKeyOtherTenant.id],
    );
    assert.deepEqual(
      await (
        await check("GET", root + "/" + created.id, undefined, "tenant-a", 200)
      ).json(),
      created,
    );
    await check("GET", root + "/" + created.id, undefined, "tenant-b", 404);
    await check(
      "GET",
      root + "/" + created.id + "/content",
      undefined,
      "tenant-b",
      404,
    );
    await check("DELETE", root + "/" + created.id, undefined, "tenant-b", 404);
    await check(
      "POST",
      root + "/" + created.id + "/grants",
      {},
      "tenant-b",
      404,
    );
    const download = await check(
      "GET",
      root + "/" + created.id + "/content",
      undefined,
      "tenant-a",
      200,
    );
    assert.equal(
      download.headers.get("content-type"),
      "application/octet-stream",
    );
    assert.equal(download.headers.get("cache-control"), "private, no-store");
    assert.equal(download.headers.get("x-content-type-options"), "nosniff");
    assert.match(
      download.headers.get("content-disposition"),
      /^attachment; filename="download"; filename\*=UTF-8''/,
    );
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), original);

    // Reject invalid encodings, paths, media signatures and client-supplied tenant.
    for (const invalid of [
      body("bad", original, { filename: "../evil.txt" }),
      body("bad", original, { filename: "a\r\nb.txt" }),
      body("bad", original, { filename: "\ud800.txt" }),
      body("bad", original, { base64: "Zg==" + " " }),
      body("bad", original, { base64: "Zh==" }), // noncanonical pad bits
      body("bad", original, { contentType: "image/png" }),
      body("bad", original, { contentType: "text/html" }),
      body("bad", original, {
        organizationId: "00000000-0000-4000-8000-000000000002",
      }),
      body("bad", Buffer.from([255]), { contentType: "text/plain" }),
      body("bad", Buffer.alloc(256 * 1024 + 1), {
        contentType: "application/octet-stream",
      }),
    ])
      await check("POST", root, invalid, "tenant-a", 400);
    await check("GET", root + "/not-a-uuid", undefined, "tenant-a", 400);
    await check("GET", root + "?limit=101", undefined, "tenant-a", 400);

    const grantPath = root + "/" + created.id + "/grants";
    const grant = await (
      await check("POST", grantPath, { expiresIn: 120 }, "tenant-a", 201)
    ).json();
    assert.match(grant.token, /^[A-Za-z0-9_-]{43}$/);
    const stored = await db.query(
      "SELECT token_digest FROM files_grants WHERE file_id=$1",
      [created.id],
    );
    assert.equal(stored.length, 1);
    assert.equal(
      stored[0].token_digest,
      createHash("sha256").update(grant.token).digest("hex"),
    );
    await check(
      "POST",
      grantPath + "/redeem",
      { token: grant.token },
      "tenant-b",
      404,
    );
    await check(
      "POST",
      root + "/" + userFileA.id + "/grants/redeem",
      { token: grant.token },
      "tenant-a",
      404,
    );
    await check(
      "POST",
      root + "/" + sameKeyOtherTenant.id + "/grants/redeem",
      { token: grant.token },
      "tenant-b",
      404,
    );
    await check(
      "POST",
      grantPath + "/redeem",
      { token: grant.token },
      "denied",
      403,
    );
    const parallel = await Promise.all(
      [0, 1, 2, 3].map(() =>
        call("POST", grantPath + "/redeem", { token: grant.token }),
      ),
    );
    assert.deepEqual(
      parallel.map((r) => r.status).sort(),
      [200, 404, 404, 404],
    );
    assert.deepEqual(
      Buffer.from(await parallel.find((r) => r.status === 200).arrayBuffer()),
      original,
    );
    const expired = await (
      await check("POST", grantPath, { expiresIn: 1 }, "tenant-a", 201)
    ).json();
    // Set expiry on the disposable database rather than sleep or use a fake clock.
    await db.query(
      "UPDATE files_grants SET expires_at=now()-interval '1 second' WHERE token_digest=$1",
      [createHash("sha256").update(expired.token).digest("hex")],
    );
    await check(
      "POST",
      grantPath + "/redeem",
      { token: expired.token },
      "tenant-a",
      404,
    );

    await check("DELETE", root + "/" + userFileA.id, undefined, "user-a", 204);
    await check("DELETE", root + "/" + userFileB.id, undefined, "user-a2", 204);
    const duplicate = await Promise.all(
      [0, 1, 2].map(() => call("POST", root, body("concurrent-retry"))),
    );
    assert.deepEqual(
      duplicate.map((r) => r.status),
      [201, 201, 201],
    );
    const duplicateIds = await Promise.all(
      duplicate.map(async (r) => (await r.json()).id),
    );
    assert.equal(new Set(duplicateIds).size, 1);
    await check(
      "DELETE",
      root + "/" + duplicateIds[0],
      undefined,
      "tenant-a",
      204,
    );

    const fullSize = Buffer.alloc(256 * 1024, 17);
    const quotaBefore = await (
      await check("GET", root + "/quota", undefined, "tenant-a", 200)
    ).json();
    assert.equal(quotaBefore.usedBytes, original.length);
    assert.equal(quotaBefore.fileCount, 1);
    assert.equal(quotaBefore.maxBytes, 2 * 1024 * 1024);
    // Eight concurrent uploads cannot all fit alongside the existing file.
    const big = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        call(
          "POST",
          root,
          body("big-" + i, fullSize, {
            contentType: "application/octet-stream",
          }),
        ),
      ),
    );
    assert.equal(big.filter((r) => r.status === 201).length, 7);
    assert.equal(big.filter((r) => r.status === 409).length, 1);
    const quotaAfter = await (
      await check("GET", root + "/quota", undefined, "tenant-a", 200)
    ).json();
    assert.equal(quotaAfter.usedBytes, original.length + 7 * fullSize.length);
    assert.equal(quotaAfter.fileCount, 8);

    // Deleting reclaims quota, invalidates the grant and never allows replay
    // of an old idempotency key to create a replacement object.
    const pending = await (
      await check("POST", grantPath, { expiresIn: 120 }, "tenant-a", 201)
    ).json();
    await check("DELETE", root + "/" + created.id, undefined, "tenant-a", 204);
    await check(
      "POST",
      grantPath + "/redeem",
      { token: pending.token },
      "tenant-a",
      404,
    );
    await check(
      "GET",
      root + "/" + created.id + "/content",
      undefined,
      "tenant-a",
      404,
    );
    await check("POST", root, body("first", original), "tenant-a", 410);
    const quotaFinal = await (
      await check("GET", root + "/quota", undefined, "tenant-a", 200)
    ).json();
    assert.equal(quotaFinal.usedBytes, 7 * fullSize.length);
    assert.equal(quotaFinal.fileCount, 7);
    const otherQuota = await (
      await check("GET", root + "/quota", undefined, "tenant-b", 200)
    ).json();
    assert.equal(otherQuota.fileCount, 1);
    await check(
      "POST",
      root,
      body("fits-now", fullSize, { contentType: "application/octet-stream" }),
      "tenant-a",
      201,
    );
    // Tenant B has one live file. The independent count limit stops the
    // 33rd file even though tiny files are nowhere near the byte limit.
    const countStatuses = [];
    for (let group = 0; group < 4; group++) {
      const responses = await Promise.all(
        Array.from({ length: 8 }, (_, j) =>
          call(
            "POST",
            root,
            body("tiny-" + (group * 8 + j), Buffer.from("a")),
            "tenant-b",
          ),
        ),
      );
      countStatuses.push(...responses.map((r) => r.status));
      await Promise.all(responses.map((r) => r.arrayBuffer()));
    }
    assert.equal(countStatuses.filter((status) => status === 201).length, 31);
    assert.equal(countStatuses.filter((status) => status === 409).length, 1);
    const countQuota = await (
      await check("GET", root + "/quota", undefined, "tenant-b", 200)
    ).json();
    assert.equal(countQuota.fileCount, 32);
    assert.ok(countQuota.usedBytes < countQuota.maxBytes);
    const spoof = await request("GET", root + "/quota", {
      token: "tenant-a",
      headers: { "x-imbria-resource": "files-b" },
    });
    assert.equal(spoof.status, 403);
    deny("tenant-a", "files.read");
    await check("GET", root, undefined, "tenant-a", 403);
    setIdentityDown(true);
    await check("GET", root, undefined, "tenant-b", 503);
  });
});

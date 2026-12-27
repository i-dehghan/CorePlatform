import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/workflow/src/index.js";
import { withService } from "./harness.mjs";

const root = "/api/v1/workflow";
const orgA = "00000000-0000-4000-8000-000000000001";
const graph = {
  key: "expense-approval",
  version: 1,
  name: "Expense approval",
  initial: "draft",
  states: [
    {
      id: "draft",
      terminal: false,
      transitions: [{ action: "submit", to: "review", kind: "manual" }],
    },
    {
      id: "review",
      terminal: false,
      dueInMinutes: 30,
      transitions: [
        { action: "accept", to: "approved", kind: "approve" },
        { action: "decline", to: "rejected", kind: "reject" },
        { action: "return", to: "draft", kind: "manual" },
      ],
    },
    { id: "approved", terminal: true, transitions: [] },
    { id: "rejected", terminal: true, transitions: [] },
  ],
};
async function asJson(response, status) {
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data;
}

test("workflow versioning, graph validation, scoped approvals, replay and tenant isolation", async () => {
  await withService(service, async ({ request, db, deny, setIdentityDown }) => {
    const call = (method, path, body, token = "tenant-a") =>
      request(method, root + path, {
        token,
        ...(body === undefined ? {} : { body }),
      });
    const post = async (path, body, status = 201, token) =>
      asJson(await call("POST", path, body, token), status);
    const get = async (path, status = 200, token) =>
      asJson(await call("GET", path, undefined, token), status);

    await get("/definitions", 401, "unknown");
    await get("/definitions", 403, "denied");
    setIdentityDown(true);
    await get("/definitions", 503, "tenant-a");
    setIdentityDown(false);
    const invalid = structuredClone(graph);
    invalid.states[1].transitions[0].to = "missing";
    await post("/definitions", invalid, 400);
    await post(
      "/definitions",
      {
        ...graph,
        states: [
          ...graph.states,
          { id: "stray", terminal: true, transitions: [] },
        ],
      },
      400,
    );
    const deadEnd = {
      ...graph,
      states: [
        {
          id: "draft",
          terminal: false,
          transitions: [
            { action: "submit", to: "review", kind: "manual" },
            { action: "trap", to: "stuck", kind: "manual" },
          ],
        },
        ...graph.states.slice(1),
        {
          id: "stuck",
          terminal: false,
          transitions: [{ action: "next", to: "stuck2", kind: "manual" }],
        },
        {
          id: "stuck2",
          terminal: false,
          transitions: [{ action: "next", to: "stuck", kind: "manual" }],
        },
      ],
    };
    await post("/definitions", deadEnd, 400);
    await post("/definitions", { ...graph, version: 2 }, 409);
    const created = await post("/definitions", graph);
    assert.equal(created.version, 1);
    await post("/definitions", graph, 409);
    const nextVersion = structuredClone(graph);
    nextVersion.version = 2;
    nextVersion.states[1].dueInMinutes = 60;
    const competing = await Promise.all([
      call("POST", "/definitions", nextVersion),
      call("POST", "/definitions", nextVersion),
    ]);
    assert.deepEqual(competing.map((x) => x.status).sort(), [201, 409]);
    const firstPage = await get("/definitions?limit=1");
    assert.equal(firstPage.items[0].version, 1);
    assert.ok(firstPage.next);
    const secondPage = await get(
      "/definitions?limit=1&" + new URLSearchParams(firstPage.next),
    );
    assert.equal(secondPage.items[0].version, 2);
    assert.equal(secondPage.next, null);
    assert.equal((await get("/definitions", 200, "tenant-b")).items.length, 0);

    const job = {
      key: graph.key,
      version: 1,
      reference: "expense-42",
      idempotencyKey: "start-expense-42",
    };
    await post("/instances", job, 404, "tenant-b");
    const starts = await Promise.all([
      post("/instances", job),
      post("/instances", job),
    ]);
    assert.equal(starts[0].id, starts[1].id);
    assert.deepEqual(starts.map((x) => x.replay).sort(), [false, true]);
    const id = starts[0].id,
      path = "/instances/" + id;
    const instance = await get(path);
    assert.equal(instance.key, graph.key);
    assert.equal(instance.version, 1);
    assert.equal(instance.state, "draft");
    assert.equal(instance.revision, 0);
    assert.equal(instance.dueAt, null);
    await post("/instances", { ...job, reference: "expense-43" }, 409);
    await post("/instances", job, 409, "user-a");
    await get(path, 404, "tenant-b");
    await get(path + "/history", 404, "tenant-b");
    assert.equal((await get("/instances", 200, "tenant-b")).items.length, 0);
    await post(
      path + "/transition",
      {
        action: "submit",
        expectedRevision: 0,
        idempotencyKey: "submit-command-1",
      },
      404,
      "tenant-b",
    );

    const submit = {
      action: "submit",
      expectedRevision: 0,
      idempotencyKey: "submit-command-1",
    };
    const submitted = await post(path + "/transition", submit);
    assert.equal(submitted.kind, "manual");
    assert.equal(submitted.to, "review");
    assert.equal(submitted.revision, 1);
    const duration = new Date(submitted.dueAt).getTime() - Date.now();
    assert.ok(
      duration > 29 * 60_000 && duration <= 30 * 60_000,
      "existing instance keeps v1 due interval",
    );
    assert.equal((await post(path + "/transition", submit)).replay, true);
    await post(path + "/transition", { ...submit, note: "changed" }, 409);
    await post(
      path + "/approve",
      {
        action: "accept",
        expectedRevision: 0,
        idempotencyKey: "wrong-revision",
      },
      409,
    );

    const due = (
      await get(
        "/work?dueBefore=" +
          encodeURIComponent(new Date(Date.now() + 31 * 60_000).toISOString()),
      )
    ).items;
    assert.ok(due.some((row) => row.id === id));
    assert.ok(!(await get("/work")).items.some((row) => row.id === id));
    const crossWork = await get(
      "/work?dueBefore=" +
        encodeURIComponent(new Date(Date.now() + 31 * 60_000).toISOString()),
      200,
      "tenant-b",
    );
    assert.equal(crossWork.items.length, 0);

    const approval = {
      action: "accept",
      expectedRevision: 1,
      idempotencyKey: "approve-command-1",
      note: "Approved",
    };
    deny("tenant-a2", "workflow.approve");
    await post(path + "/approve", approval, 403, "tenant-a2");
    await post(path + "/transition", approval, 403);
    await post(path + "/reject", approval, 403);
    const rejection = {
      action: "decline",
      expectedRevision: 1,
      idempotencyKey: "reject-command-1",
    };
    const outcomes = await Promise.all([
      call("POST", path + "/approve", approval, "user-a"),
      call("POST", path + "/reject", rejection, "user-a2"),
    ]);
    assert.deepEqual(outcomes.map((x) => x.status).sort(), [201, 409]);
    const winner = outcomes.findIndex((x) => x.status === 201);
    const selected = winner === 0 ? approval : rejection;
    const endpoint = winner === 0 ? "approve" : "reject";
    const winnerToken = winner === 0 ? "user-a" : "user-a2";
    const loserToken = winner === 0 ? "user-a2" : "user-a";
    const terminal = await outcomes[winner].json();
    assert.equal(terminal.status, "completed");
    assert.equal(terminal.revision, 2);
    assert.equal(terminal.dueAt, null);
    const updated = await get(path);
    assert.equal(updated.status, "completed");
    assert.equal(updated.state, terminal.to);
    const replay = await post(
      path + "/" + endpoint,
      selected,
      201,
      winnerToken,
    );
    assert.equal(replay.replay, true);
    assert.equal(replay.revision, 2);
    await post(path + "/" + endpoint, selected, 409, loserToken);
    const oldReplay = await post(path + "/transition", submit);
    assert.equal(oldReplay.replay, true);
    assert.equal(oldReplay.to, "review");
    assert.equal(oldReplay.revision, 1);
    await post(
      path + "/transition",
      {
        action: "submit",
        expectedRevision: 2,
        idempotencyKey: "terminal-command",
      },
      409,
    );
    const history = await get(path + "/history?limit=2");
    assert.deepEqual(
      history.items.map((x) => x.revision),
      [0, 1],
    );
    const tail = await get(
      path + "/history?" + new URLSearchParams(history.next),
    );
    assert.deepEqual(
      tail.items.map((x) => x.revision),
      [2],
    );
    assert.ok(tail.items[0].actor.subject);
    assert.equal(tail.next, null);
    assert.ok(
      !(
        await get(
          "/work?dueBefore=" +
            encodeURIComponent(
              new Date(Date.now() + 31 * 60_000).toISOString(),
            ),
        )
      ).items.some((row) => row.id === id),
    );

    // Audit persistence and no duplicate side effects.
    const [persisted] = await db.query(
      "SELECT count(*)::int AS count FROM workflow_history WHERE organization_id=$1 AND instance_id=$2",
      [orgA, id],
    );
    assert.equal(persisted.count, 3);
  });
});

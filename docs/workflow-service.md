# Workflow Engine

Independent NestJS process: service key `workflow`; own PostgreSQL data and schema (embedded PGlite laboratory only). Uses the shared Imbria audience/tenant/permission guard; organization and actor are exclusively derived from the validated bearer token. No credential/tenant identifiers are accepted in workflow request bodies.

The engine stores immutable, explicit versioned state graphs, concrete instances pinned to a graph version, optimistic revision numbers, and append-only transition history. Definitions must have 2–32 states, at most 16 transitions per state, unique action names within each state, reachable states and a terminal path from every state. Terminal states have no actions/due dates. A guarded cycle between distinct states is permitted; self-transitions are not. No scripts, expressions, arbitrary code execution, jobs, or URLs are accepted. Definition versions are monotonically increasing, with atomic unique-key enforcement.

## Endpoints

All paths below are under `/api/v1/workflow`, require `Authorization: Bearer <opaque Imbria token>` and the deployment's configured `X-Imbria-Resource` if more than one resource is bound.

| Method and path | Required Imbria permission | Behaviour |
| --- | --- | --- |
| POST /definitions | workflow.define | Create next immutable definition version |
| GET /definitions | workflow.read | Keyset list; optional `key`, `afterKey`, `afterVersion`, `limit` |
| POST /instances | workflow.start | Start a concrete instance; replay-safe tenant-wide start key |
| GET /instances | workflow.read | Keyset list; optional `key`, `status=active\|completed`, `after`, `limit` |
| GET /instances/:id | workflow.read | Current instance state |
| POST /instances/:id/transition | workflow.transition | A graph action of kind `manual` |
| POST /instances/:id/approve | workflow.approve | A graph action of kind `approve` |
| POST /instances/:id/reject | workflow.reject | A graph action of kind `reject` |
| GET /instances/:id/history | workflow.read | Immutable history; optional `afterRevision`, `limit` |
| GET /work | workflow.read | Active instances due by `dueBefore` (defaults now); chronological cursor `afterDue`, `afterId`, limit |

List responses contain `items` and `next` (cursor object or null). Pass all cursor fields as query parameters for the next page. Work cursors also preserve `dueBefore`.

### Define an approval flow

```json
{
  "key": "expense-approval",
  "version": 1,
  "name": "Expense approval",
  "initial": "review",
  "states": [
    {
      "id": "review",
      "terminal": false,
      "dueInMinutes": 60,
      "transitions": [
        {"action": "accept", "to": "approved", "kind": "approve"},
        {"action": "decline", "to": "rejected", "kind": "reject"}
      ]
    },
    {"id": "approved", "terminal": true, "transitions": []},
    {"id": "rejected", "terminal": true, "transitions": []}
  ]
}
```

Start via POST /instances:

```json
{"key":"expense-approval","version":1,"reference":"expense-42","idempotencyKey":"start-expense-42"}
```

For the returned instance UUID and initial revision 0, send POST /instances/:id/approve:

```json
{"action":"accept","expectedRevision":0,"idempotencyKey":"expense-42-approval","note":"Reviewed"}
```

The operation requires approval permission and must match the graph action's kind. A generic transition scope never bypasses this. Concurrent distinct commands with the same revision cannot both succeed; row lock, compare-and-set and history insertion execute in one transaction. Duplicate command key with the same authenticated actor and payload returns the original recorded transition result with `replay: true`, even if later transitions occurred. Start replay returns the same instance and current state. Changed payload/actor with a reused key returns 409. Revision mismatch, invalid action, terminal instance, prior version, or conflicting replay returns 409. Foreign tenant IDs/instances yield not-found, denied permissions 403, malformed body 400.

State entry sets an optional deadline from server time, while terminal entry clears it. Work lookup is read-only and does not claim or execute background jobs. References/notes are bounded plain text; do not put credentials, payment data, or sensitive payloads in them. Workflow permissions are tenant-wide in this increment; per-instance assignment, separation of duties and expression-based conditions remain future work.

### Testing and boundaries

`npm run build` then `node --test tests/workflow.test.mjs` exercises the HTTP entry points and persistence (test identity stub); verifies invalid and unreachable graphs, immutable monotonic versions, idempotency, concurrent commands, separate approval/rejection kinds, history, due work and cross-tenant denial. Real Imbria integration is tested separately by the shared runtime suite. No external sends or production scheduling. Next increments: assigned human work, persistent job lease/scheduler and delivery outbox, event-driven service integration and retention policy; do not treat this slice as a production-certified BPMN engine.

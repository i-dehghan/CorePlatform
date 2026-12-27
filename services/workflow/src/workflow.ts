import {
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Database, type Actor } from "../../../packages/runtime/src/index.js";
import {
  type DefinitionInput,
  type State,
  type StartInput,
  type TransitionInput,
  type TransitionKind,
  type definitionList,
  type instanceList,
  type workList,
  type historyList,
  validateGraph,
} from "./domain.js";

type Attribution = {
  kind: string;
  clientId: string;
  resource: string;
  subject?: string;
};
function attribution(actor: Actor): Attribution {
  // subject is supplied only by the authenticated runtime, never by request data.
  const subject = actor.subject;
  return {
    kind: actor.kind,
    clientId: actor.clientId,
    resource: actor.resource,
    ...(subject ? { subject } : {}),
  };
}
function equalActor(a: Attribution, b: Attribution): boolean {
  return (
    a.kind === b.kind &&
    a.clientId === b.clientId &&
    a.resource === b.resource &&
    a.subject === b.subject
  );
}
function makeDue(state: State): Date | null {
  return state.dueInMinutes
    ? new Date(Date.now() + state.dueInMinutes * 60_000)
    : null;
}

type DefinitionRow = {
  key: string;
  version: number;
  name: string;
  graph: { initial: string; states: State[] };
  created_by: Attribution;
  created_at: Date | string;
};
type InstanceRow = {
  id: string;
  definition_key: string;
  definition_version: number;
  reference: string | null;
  state: string;
  status: string;
  revision: number;
  due_at: Date | string | null;
  created_by: Attribution;
  created_at: Date | string;
  updated_at: Date | string;
};
type HistoryRow = {
  revision: number;
  command_key: string;
  action: string;
  kind: string;
  from_state: string | null;
  to_state: string;
  status: string;
  due_at: Date | string | null;
  actor: Attribution;
  note: string | null;
  occurred_at: Date | string;
};
const definitionColumns = "key,version,name,graph,created_by,created_at";
const instanceColumns =
  "id,definition_key,definition_version,reference,state,status,revision,due_at,created_by,created_at,updated_at";
const historyColumns =
  "revision,command_key,action,kind,from_state,to_state,status,due_at,actor,note,occurred_at";
const definitionView = (r: DefinitionRow) => ({
  key: r.key,
  version: r.version,
  name: r.name,
  ...r.graph,
  createdBy: r.created_by,
  createdAt: r.created_at,
});
const instanceView = (r: InstanceRow) => ({
  id: r.id,
  key: r.definition_key,
  version: r.definition_version,
  reference: r.reference,
  state: r.state,
  status: r.status,
  revision: r.revision,
  dueAt: r.due_at,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const historyView = (r: HistoryRow) => ({
  revision: r.revision,
  action: r.action,
  kind: r.kind,
  from: r.from_state,
  to: r.to_state,
  status: r.status,
  dueAt: r.due_at,
  actor: r.actor,
  note: r.note,
  occurredAt: r.occurred_at,
});
function bounded<T, C, V>(
  rows: T[],
  limit: number,
  cursor: (r: T) => C,
  view: (r: T) => V,
) {
  const items = rows.slice(0, limit);
  return {
    items: items.map(view),
    next: rows.length > limit ? cursor(items.at(-1)!) : null,
  };
}

@Injectable()
export class WorkflowEngine {
  constructor(private readonly db: Database) {}

  async define(actor: Actor, input: DefinitionInput) {
    validateGraph(input);
    return this.db.tx(async (q) => {
      const [latest] = await q.query<{ latest: number }>(
        "SELECT coalesce(max(version),0) AS latest FROM workflow_definitions WHERE organization_id=$1 AND key=$2",
        [actor.organizationId, input.key],
      );
      if (Number(latest.latest) + 1 !== input.version)
        throw new ConflictException(
          "Definition version must follow the latest version",
        );
      const [row] = await q.query<DefinitionRow>(
        `INSERT INTO workflow_definitions (organization_id,key,version,name,graph,created_by) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb)
         ON CONFLICT (organization_id,key,version) DO NOTHING RETURNING ${definitionColumns}`,
        [
          actor.organizationId,
          input.key,
          input.version,
          input.name,
          JSON.stringify({ initial: input.initial, states: input.states }),
          JSON.stringify(attribution(actor)),
        ],
      );
      if (!row)
        throw new ConflictException("Definition version already exists");
      return definitionView(row);
    });
  }

  async definitions(actor: Actor, filter: z.infer<typeof definitionList>) {
    const rows = await this.db.query<DefinitionRow>(
      `SELECT ${definitionColumns} FROM workflow_definitions
       WHERE organization_id=$1 AND ($2::text IS NULL OR key=$2)
       AND ($3::text IS NULL OR (key,version)>($3::text,$4::integer))
       ORDER BY key,version LIMIT $5`,
      [
        actor.organizationId,
        filter.key ?? null,
        filter.afterKey ?? null,
        filter.afterVersion ?? null,
        filter.limit + 1,
      ],
    );
    return bounded(
      rows,
      filter.limit,
      (r) => ({ afterKey: r.key, afterVersion: r.version }),
      definitionView,
    );
  }

  async start(actor: Actor, input: StartInput) {
    const principal = attribution(actor);
    return this.db.tx(async (q) => {
      const [definition] = await q.query<DefinitionRow>(
        `SELECT ${definitionColumns} FROM workflow_definitions WHERE organization_id=$1 AND key=$2 AND version=$3`,
        [actor.organizationId, input.key, input.version],
      );
      if (!definition)
        throw new NotFoundException("Workflow definition not found");
      const initial = definition.graph.states.find(
        (s) => s.id === definition.graph.initial,
      )!;
      const dueAt = makeDue(initial);
      const [row] = await q.query<InstanceRow>(
        `INSERT INTO workflow_instances (organization_id,id,definition_key,definition_version,reference,state,status,revision,due_at,created_by,start_key)
         VALUES ($1,$2,$3,$4,$5,$6,'active',0,$7,$8::jsonb,$9)
         ON CONFLICT (organization_id,start_key) DO NOTHING RETURNING ${instanceColumns}`,
        [
          actor.organizationId,
          randomUUID(),
          input.key,
          input.version,
          input.reference ?? null,
          initial.id,
          dueAt,
          JSON.stringify(principal),
          input.idempotencyKey,
        ],
      );
      if (!row) {
        const [existing] = await q.query<InstanceRow>(
          `SELECT ${instanceColumns} FROM workflow_instances WHERE organization_id=$1 AND start_key=$2`,
          [actor.organizationId, input.idempotencyKey],
        );
        if (
          !existing ||
          existing.definition_key !== input.key ||
          existing.definition_version !== input.version ||
          existing.reference !== (input.reference ?? null) ||
          !equalActor(existing.created_by, principal)
        ) {
          throw new ConflictException(
            "Idempotency key already used for a different command",
          );
        }
        return { ...instanceView(existing), replay: true };
      }
      await q.query(
        `INSERT INTO workflow_history (organization_id,instance_id,revision,command_key,action,kind,from_state,to_state,status,due_at,actor)
         VALUES ($1,$2,0,$3,'start','start',NULL,$4,'active',$5,$6::jsonb)`,
        [
          actor.organizationId,
          row.id,
          "start:" + input.idempotencyKey,
          initial.id,
          dueAt,
          JSON.stringify(principal),
        ],
      );
      return { ...instanceView(row), replay: false };
    });
  }

  async transition(
    actor: Actor,
    id: string,
    kind: TransitionKind,
    input: TransitionInput,
  ) {
    const principal = attribution(actor);
    return this.db.tx(async (q) => {
      // Serialize all commands for this instance, then check replay before expectedRevision.
      const [instance] = await q.query<InstanceRow>(
        `SELECT ${instanceColumns} FROM workflow_instances WHERE organization_id=$1 AND id=$2 FOR UPDATE`,
        [actor.organizationId, id],
      );
      if (!instance) throw new NotFoundException("Workflow instance not found");
      const commandKey = "transition:" + input.idempotencyKey;
      const [previous] = await q.query<HistoryRow>(
        `SELECT ${historyColumns} FROM workflow_history WHERE organization_id=$1 AND instance_id=$2 AND command_key=$3`,
        [actor.organizationId, id, commandKey],
      );
      if (previous) {
        if (
          previous.kind !== kind ||
          previous.action !== input.action ||
          previous.revision - 1 !== input.expectedRevision ||
          previous.note !== (input.note ?? null) ||
          !equalActor(previous.actor, principal)
        )
          throw new ConflictException(
            "Idempotency key already used for a different command",
          );
        return { id, ...historyView(previous), replay: true };
      }
      if (instance.revision !== input.expectedRevision)
        throw new ConflictException("Workflow revision changed");
      if (instance.status !== "active")
        throw new ConflictException("Workflow is complete");
      if (instance.revision >= 1_000_000)
        throw new ConflictException("Workflow revision limit reached");

      const [definition] = await q.query<DefinitionRow>(
        `SELECT ${definitionColumns} FROM workflow_definitions WHERE organization_id=$1 AND key=$2 AND version=$3`,
        [
          actor.organizationId,
          instance.definition_key,
          instance.definition_version,
        ],
      );
      if (!definition)
        throw new ConflictException("Workflow definition missing");
      const graph = definition.graph;
      const current = graph.states.find((s) => s.id === instance.state);
      const edge = current?.transitions.find((t) => t.action === input.action);
      if (!edge)
        throw new ConflictException("Action unavailable in current state");
      // A caller with only workflow.transition cannot bypass the approval or rejection scope.
      if (edge.kind !== kind)
        throw new ForbiddenException("Wrong command type for action");
      const target = graph.states.find((s) => s.id === edge.to)!;
      const dueAt = makeDue(target);
      const status = target.terminal ? "completed" : "active";
      const [updated] = await q.query<InstanceRow>(
        `UPDATE workflow_instances SET state=$3,status=$4,due_at=$5,revision=revision+1,updated_at=now()
         WHERE organization_id=$1 AND id=$2 AND revision=$6 RETURNING ${instanceColumns}`,
        [
          actor.organizationId,
          id,
          target.id,
          status,
          dueAt,
          input.expectedRevision,
        ],
      );
      if (!updated) throw new ConflictException("Workflow revision changed");
      const [event] = await q.query<HistoryRow>(
        `INSERT INTO workflow_history (organization_id,instance_id,revision,command_key,action,kind,from_state,to_state,status,due_at,actor,note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12) RETURNING ${historyColumns}`,
        [
          actor.organizationId,
          id,
          updated.revision,
          commandKey,
          input.action,
          kind,
          current!.id,
          target.id,
          status,
          dueAt,
          JSON.stringify(principal),
          input.note ?? null,
        ],
      );
      return { id, ...historyView(event), replay: false };
    });
  }

  async instance(actor: Actor, id: string) {
    const [row] = await this.db.query<InstanceRow>(
      `SELECT ${instanceColumns} FROM workflow_instances WHERE organization_id=$1 AND id=$2`,
      [actor.organizationId, id],
    );
    if (!row) throw new NotFoundException("Workflow instance not found");
    return instanceView(row);
  }

  async instances(actor: Actor, filter: z.infer<typeof instanceList>) {
    const rows = await this.db.query<InstanceRow>(
      `SELECT ${instanceColumns} FROM workflow_instances
       WHERE organization_id=$1 AND ($2::text IS NULL OR definition_key=$2)
       AND ($3::text IS NULL OR status=$3) AND ($4::uuid IS NULL OR id>$4::uuid)
       ORDER BY id LIMIT $5`,
      [
        actor.organizationId,
        filter.key ?? null,
        filter.status ?? null,
        filter.after ?? null,
        filter.limit + 1,
      ],
    );
    return bounded(rows, filter.limit, (r) => ({ after: r.id }), instanceView);
  }

  async work(actor: Actor, filter: z.infer<typeof workList>) {
    const before = filter.dueBefore ?? new Date().toISOString();
    const rows = await this.db.query<InstanceRow>(
      `SELECT ${instanceColumns} FROM workflow_instances
       WHERE organization_id=$1 AND status='active' AND due_at IS NOT NULL AND due_at<=$2::timestamptz
       AND ($3::timestamptz IS NULL OR (due_at,id)>($3::timestamptz,$4::uuid))
       ORDER BY due_at,id LIMIT $5`,
      [
        actor.organizationId,
        before,
        filter.afterDue ?? null,
        filter.afterId ?? null,
        filter.limit + 1,
      ],
    );
    return {
      dueBefore: before,
      ...bounded(
        rows,
        filter.limit,
        (r) => ({ dueBefore: before, afterDue: r.due_at, afterId: r.id }),
        instanceView,
      ),
    };
  }

  async history(actor: Actor, id: string, filter: z.infer<typeof historyList>) {
    await this.instance(actor, id);
    const rows = await this.db.query<HistoryRow>(
      `SELECT ${historyColumns} FROM workflow_history WHERE organization_id=$1 AND instance_id=$2
       AND revision>$3 ORDER BY revision LIMIT $4`,
      [actor.organizationId, id, filter.afterRevision, filter.limit + 1],
    );
    return bounded(
      rows,
      filter.limit,
      (r) => ({ afterRevision: r.revision }),
      historyView,
    );
  }
}

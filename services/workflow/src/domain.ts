import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

const slug = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
export const uuid = z.string().uuid();
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_.:-]{8,128}$/);
const positiveRevision = z.number().int().min(0).max(1_000_000);
const transitionKinds = z.enum(["manual", "approve", "reject"]);
export type TransitionKind = z.infer<typeof transitionKinds>;
const edge = z
  .object({
    action: slug,
    to: slug,
    kind: transitionKinds,
  })
  .strict();

const state = z
  .object({
    id: slug,
    terminal: z.boolean(),
    dueInMinutes: z.number().int().min(1).max(525600).optional(),
    transitions: z.array(edge).max(16),
  })
  .strict();

export const definitionInput = z
  .object({
    key: slug,
    version: z.number().int().min(1).max(1_000_000),
    name: z.string().trim().min(1).max(120),
    initial: slug,
    states: z.array(state).min(2).max(32),
  })
  .strict();
export type DefinitionInput = z.infer<typeof definitionInput>;
export type State = z.infer<typeof state>;

export const startInput = z
  .object({
    key: slug,
    version: z.number().int().min(1).max(1_000_000),
    reference: z.string().trim().min(1).max(200).optional(),
    idempotencyKey,
  })
  .strict();
export type StartInput = z.infer<typeof startInput>;

export const transitionInput = z
  .object({
    action: slug,
    expectedRevision: positiveRevision,
    idempotencyKey,
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type TransitionInput = z.infer<typeof transitionInput>;
const limit = z.coerce.number().int().min(1).max(100).default(50);
export const definitionList = z
  .object({
    key: slug.optional(),
    afterKey: slug.optional(),
    afterVersion: z.coerce.number().int().min(1).max(1_000_000).optional(),
    limit,
  })
  .strict()
  .refine(
    (v) => (v.afterKey === undefined) === (v.afterVersion === undefined),
    "Provide both cursor fields",
  );
export const instanceList = z
  .object({
    key: slug.optional(),
    status: z.enum(["active", "completed"]).optional(),
    after: uuid.optional(),
    limit,
  })
  .strict();
export const workList = z
  .object({
    dueBefore: z.string().datetime({ offset: true }).optional(),
    afterDue: z.string().datetime({ offset: true }).optional(),
    afterId: uuid.optional(),
    limit,
  })
  .strict()
  .refine(
    (v) => (v.afterDue === undefined) === (v.afterId === undefined),
    "Provide both cursor fields",
  );
export const historyList = z
  .object({
    afterRevision: z.coerce.number().int().min(-1).max(1_000_000).default(-1),
    limit,
  })
  .strict();

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new BadRequestException(message);
}

/** Only finite graphs with reachable states and a terminal path from every state are accepted. */
export function validateGraph(definition: DefinitionInput): void {
  const states = new Map(definition.states.map((s) => [s.id, s]));
  check(states.size === definition.states.length, "Duplicate state");
  check(states.has(definition.initial), "Unknown initial state");
  check(
    !states.get(definition.initial)!.terminal,
    "Initial state must not be terminal",
  );
  const terminal = definition.states.filter((s) => s.terminal);
  check(terminal.length > 0, "At least one terminal state required");
  for (const s of definition.states) {
    check(
      s.terminal
        ? s.transitions.length === 0 && s.dueInMinutes === undefined
        : s.transitions.length > 0,
      "Terminal states cannot have transitions or due dates; active states need transitions",
    );
    check(
      new Set(s.transitions.map((t) => t.action)).size === s.transitions.length,
      "Duplicate action within state",
    );
    for (const t of s.transitions) {
      check(states.has(t.to), "Transition target does not exist");
      check(t.to !== s.id, "Self-transitions are not supported");
    }
  }
  const reachable = new Set([definition.initial]);
  const pending = [definition.initial];
  while (pending.length) {
    const s = states.get(pending.pop()!)!;
    for (const t of s.transitions)
      if (!reachable.has(t.to)) {
        reachable.add(t.to);
        pending.push(t.to);
      }
  }
  check(reachable.size === states.size, "Unreachable state");
  const canTerminate = new Set(terminal.map((s) => s.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of definition.states)
      if (
        !canTerminate.has(s.id) &&
        s.transitions.some((t) => canTerminate.has(t.to))
      ) {
        canTerminate.add(s.id);
        changed = true;
      }
  }
  check(
    canTerminate.size === states.size,
    "Every state must have a path to completion",
  );
}

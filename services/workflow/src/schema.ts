export const schema = `
CREATE TABLE IF NOT EXISTS workflow_definitions (
  organization_id text NOT NULL,
  key text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  name text NOT NULL,
  graph jsonb NOT NULL,
  created_by jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, key, version)
);
CREATE TABLE IF NOT EXISTS workflow_instances (
  organization_id text NOT NULL,
  id uuid NOT NULL,
  definition_key text NOT NULL,
  definition_version integer NOT NULL,
  reference text,
  state text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'completed')),
  revision integer NOT NULL CHECK (revision >= 0),
  due_at timestamptz,
  created_by jsonb NOT NULL,
  start_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, id),
  UNIQUE (organization_id, start_key),
  FOREIGN KEY (organization_id, definition_key, definition_version)
    REFERENCES workflow_definitions(organization_id, key, version),
  CHECK (status = 'active' OR due_at IS NULL)
);
CREATE INDEX IF NOT EXISTS workflow_instances_due_idx ON workflow_instances (organization_id, due_at, id) WHERE status = 'active' AND due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS workflow_instances_definition_idx ON workflow_instances (organization_id, definition_key, id);
CREATE TABLE IF NOT EXISTS workflow_history (
  organization_id text NOT NULL,
  instance_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision >= 0),
  command_key text NOT NULL,
  action text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('start', 'manual', 'approve', 'reject')),
  from_state text,
  to_state text NOT NULL,
  status text NOT NULL CHECK (status IN ('active','completed')),
  due_at timestamptz,
  actor jsonb NOT NULL,
  note text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, instance_id, revision),
  UNIQUE (organization_id, instance_id, command_key),
  FOREIGN KEY (organization_id, instance_id)
    REFERENCES workflow_instances(organization_id, id),
  CHECK ((kind = 'start' AND revision = 0 AND from_state IS NULL)
    OR (kind <> 'start' AND revision > 0 AND from_state IS NOT NULL))
);
`;

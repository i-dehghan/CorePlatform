export const schema = `
CREATE TABLE IF NOT EXISTS files_usage (
  organization_id text PRIMARY KEY,
  bytes bigint NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  file_count integer NOT NULL DEFAULT 0 CHECK (file_count >= 0)
);
CREATE TABLE IF NOT EXISTS files_objects (
  id uuid PRIMARY KEY,
  organization_id text NOT NULL,
  creator_kind text NOT NULL CHECK (creator_kind IN ('machine','user')),
  creator_id text NOT NULL,
  idempotency_key text NOT NULL,
  filename text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0),
  sha256 text NOT NULL CHECK (length(sha256) = 64),
  content bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (organization_id, creator_kind, creator_id, idempotency_key),
  UNIQUE (organization_id, id),
  CHECK ((deleted_at IS NULL AND content IS NOT NULL AND octet_length(content) = byte_size)
    OR (deleted_at IS NOT NULL AND content IS NULL))
);
CREATE INDEX IF NOT EXISTS files_objects_org_idx
  ON files_objects (organization_id, created_at DESC, id) WHERE deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS files_grants (
  token_digest text PRIMARY KEY CHECK (length(token_digest) = 64),
  organization_id text NOT NULL,
  file_id uuid NOT NULL,
  issuer_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  FOREIGN KEY (organization_id, file_id)
    REFERENCES files_objects(organization_id, id)
);
CREATE INDEX IF NOT EXISTS files_grants_file_idx
  ON files_grants (organization_id, file_id, expires_at);
`;

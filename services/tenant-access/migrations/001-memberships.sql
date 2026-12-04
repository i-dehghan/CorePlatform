\set ON_ERROR_STOP on
\getenv reader_password WCP_POSTGRES_READER_PASSWORD

BEGIN;
SELECT pg_advisory_xact_lock(72003001);
CREATE SCHEMA IF NOT EXISTS tenant_access;

CREATE TABLE IF NOT EXISTS tenant_access.subjects (
    subject_id text PRIMARY KEY CHECK (length(subject_id) > 0)
);

CREATE TABLE IF NOT EXISTS tenant_access.tenants (
    tenant_id text PRIMARY KEY CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,62}$')
);

CREATE TABLE IF NOT EXISTS tenant_access.memberships (
    subject_id text NOT NULL REFERENCES tenant_access.subjects(subject_id),
    tenant_id text NOT NULL REFERENCES tenant_access.tenants(tenant_id),
    role text NOT NULL CHECK (role IN ('member', 'admin')),
    PRIMARY KEY (subject_id, tenant_id)
);

SELECT format('CREATE ROLE wcp_tenant_reader LOGIN PASSWORD %L', :'reader_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'wcp_tenant_reader')
\gexec

GRANT USAGE ON SCHEMA tenant_access TO wcp_tenant_reader;
GRANT SELECT ON tenant_access.memberships TO wcp_tenant_reader;
COMMIT;

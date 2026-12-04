\set ON_ERROR_STOP on
BEGIN;
INSERT INTO tenant_access.subjects (subject_id)
VALUES ('da71a128-270b-43a8-a491-df937fed6d16') ON CONFLICT DO NOTHING;
INSERT INTO tenant_access.tenants (tenant_id)
VALUES ('demo-a'), ('demo-b') ON CONFLICT DO NOTHING;
INSERT INTO tenant_access.memberships (subject_id, tenant_id, role)
VALUES ('da71a128-270b-43a8-a491-df937fed6d16', 'demo-a', 'member')
ON CONFLICT DO NOTHING;
COMMIT;

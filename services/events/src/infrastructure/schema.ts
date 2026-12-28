export const schema = `
CREATE TABLE IF NOT EXISTS event_tenants (organization_id text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS event_records (
 organization_id text NOT NULL REFERENCES event_tenants(organization_id), event_id uuid NOT NULL, position bigserial UNIQUE NOT NULL,
 type text NOT NULL, source text NOT NULL, actor text NOT NULL, subject_ref text,
 occurred_at timestamptz NOT NULL, published_at timestamptz NOT NULL DEFAULT now(),
 data jsonb NOT NULL, digest text NOT NULL, PRIMARY KEY(organization_id,event_id)
);
CREATE INDEX IF NOT EXISTS event_records_org_position_idx ON event_records(organization_id,position);
CREATE TABLE IF NOT EXISTS event_subscriptions (
 id uuid PRIMARY KEY, position bigserial UNIQUE NOT NULL, organization_id text NOT NULL REFERENCES event_tenants(organization_id),
 name text NOT NULL, event_type text NOT NULL, mode text NOT NULL CHECK(mode IN ('pull','webhook')),
 endpoint_key text,target_digest text,enabled boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),disabled_at timestamptz,
 UNIQUE(organization_id,id),UNIQUE(organization_id,name),CHECK((mode='webhook' AND endpoint_key IS NOT NULL AND target_digest IS NOT NULL) OR (mode='pull' AND endpoint_key IS NULL AND target_digest IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS event_subscriptions_webhook_active_idx ON event_subscriptions(organization_id,event_type,endpoint_key) WHERE enabled AND mode='webhook';
CREATE INDEX IF NOT EXISTS event_subscriptions_filter_idx ON event_subscriptions(organization_id,event_type) WHERE enabled;
CREATE TABLE IF NOT EXISTS event_deliveries (
 id uuid PRIMARY KEY, position bigserial UNIQUE NOT NULL, organization_id text NOT NULL,
 event_id uuid NOT NULL, subscription_id uuid NOT NULL, mode text NOT NULL CHECK(mode IN ('pull','webhook')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','leased','delivered','dead')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 8),
 total_attempts integer NOT NULL DEFAULT 0 CHECK(total_attempts BETWEEN 0 AND 32), replay_count integer NOT NULL DEFAULT 0 CHECK(replay_count BETWEEN 0 AND 3),
 available_at timestamptz NOT NULL DEFAULT now(), lease_id uuid,lease_until timestamptz,
 delivered_at timestamptz,last_error text, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,event_id,subscription_id),
 FOREIGN KEY(organization_id,event_id) REFERENCES event_records(organization_id,event_id),
 FOREIGN KEY(organization_id,subscription_id) REFERENCES event_subscriptions(organization_id,id),
 CHECK((state='leased' AND lease_id IS NOT NULL AND lease_until IS NOT NULL) OR (state<>'leased' AND lease_id IS NULL AND lease_until IS NULL)),
 CHECK((state='delivered')=(delivered_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS event_delivery_org_position_idx ON event_deliveries(organization_id,position);
CREATE INDEX IF NOT EXISTS event_delivery_pending_idx ON event_deliveries(available_at,position) WHERE mode='webhook' AND state IN ('pending','leased');
CREATE INDEX IF NOT EXISTS event_inbox_pending_idx ON event_deliveries(organization_id,subscription_id,position) WHERE mode='pull' AND state='pending';
CREATE TABLE IF NOT EXISTS event_inbox_receipts (
 organization_id text NOT NULL, delivery_id uuid NOT NULL, actor text NOT NULL, acknowledged_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,delivery_id), FOREIGN KEY(organization_id,delivery_id) REFERENCES event_deliveries(organization_id,id)
);
CREATE TABLE IF NOT EXISTS event_admin_audit (
 id uuid PRIMARY KEY, position bigserial UNIQUE NOT NULL, organization_id text NOT NULL,
 subscription_id uuid NOT NULL, delivery_id uuid, actor text NOT NULL,
 action text NOT NULL CHECK(action IN ('subscription.created','subscription.disabled','delivery.replayed')),
 reason text, idempotency_key text, replay_generation integer, occurred_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,idempotency_key),
 FOREIGN KEY(organization_id,subscription_id) REFERENCES event_subscriptions(organization_id,id),
 FOREIGN KEY(organization_id,delivery_id) REFERENCES event_deliveries(organization_id,id)
);
CREATE INDEX IF NOT EXISTS event_audit_org_position_idx ON event_admin_audit(organization_id,position);
`;

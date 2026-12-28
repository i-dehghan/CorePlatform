export const schema=`
CREATE TABLE IF NOT EXISTS configuration_scopes (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL CHECK(environment IN ('dev','sandbox','production')),
 resource text NOT NULL UNIQUE,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,product,environment)
);
CREATE TABLE IF NOT EXISTS configuration_heads (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('flag','setting')),key text NOT NULL,
 value_type text,current_version integer NOT NULL DEFAULT 0 CHECK(current_version BETWEEN 0 AND 1000),
 PRIMARY KEY(organization_id,product,environment,kind,key),
 FOREIGN KEY(organization_id,product,environment) REFERENCES configuration_scopes(organization_id,product,environment),
 CHECK((kind='flag' AND value_type IS NULL) OR (kind='setting' AND value_type IS NOT NULL AND value_type IN ('boolean','integer','string','string_list')))
);
CREATE TABLE IF NOT EXISTS configuration_revisions (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL,kind text NOT NULL,key text NOT NULL,
 version integer NOT NULL CHECK(version BETWEEN 1 AND 1000),definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),
 actor text NOT NULL,action text NOT NULL CHECK(action IN ('set','rollback')),
 source_version integer,reason text,request_key text NOT NULL,request_digest text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,product,environment,kind,key,version),
 UNIQUE(organization_id,product,environment,kind,key,request_key),
 FOREIGN KEY(organization_id,product,environment,kind,key) REFERENCES configuration_heads(organization_id,product,environment,kind,key),
 FOREIGN KEY(organization_id,product,environment,kind,key,source_version) REFERENCES configuration_revisions(organization_id,product,environment,kind,key,version),
 CHECK((action='set' AND source_version IS NULL AND reason IS NULL) OR (action='rollback' AND source_version IS NOT NULL AND source_version<version AND reason IS NOT NULL AND reason IN ('configuration_error','release_rollback','operator_reviewed')))
);
`;

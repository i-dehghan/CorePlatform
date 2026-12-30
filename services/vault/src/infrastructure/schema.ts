export const schema=`
CREATE TABLE IF NOT EXISTS vault_scopes (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL CHECK(environment IN ('dev','sandbox')),
 resource text NOT NULL UNIQUE,issuer text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,product,environment)
);
CREATE TABLE IF NOT EXISTS vault_heads (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL,key text NOT NULL,
 current_version integer NOT NULL CHECK(current_version BETWEEN 0 AND 1000),
 PRIMARY KEY(organization_id,product,environment,key),
 FOREIGN KEY(organization_id,product,environment) REFERENCES vault_scopes(organization_id,product,environment)
);
CREATE TABLE IF NOT EXISTS vault_versions (
 organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL,key text NOT NULL,version integer NOT NULL CHECK(version BETWEEN 1 AND 1000),
 key_id text NOT NULL,ciphertext text NOT NULL CHECK(length(ciphertext) BETWEEN 2 AND 5462),
 nonce text NOT NULL CHECK(length(nonce)=16),tag text NOT NULL CHECK(length(tag)=22),
 wrapped_ciphertext text NOT NULL CHECK(length(wrapped_ciphertext)=43),
 wrapped_nonce text NOT NULL CHECK(length(wrapped_nonce)=16),wrapped_tag text NOT NULL CHECK(length(wrapped_tag)=22),
 request_key text NOT NULL,actor_client_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),rewrapped_at timestamptz,
 PRIMARY KEY(organization_id,product,environment,key,version),
 UNIQUE(organization_id,product,environment,key,request_key),
 FOREIGN KEY(organization_id,product,environment,key) REFERENCES vault_heads(organization_id,product,environment,key)
);
CREATE TABLE IF NOT EXISTS vault_audit (
 id uuid PRIMARY KEY,organization_id text NOT NULL,product text NOT NULL,environment text NOT NULL,key text NOT NULL,version integer NOT NULL,
 actor_client_id text NOT NULL,action text NOT NULL CHECK(action IN ('write','read','rewrap')),key_id text NOT NULL,previous_key_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,product,environment,key,version) REFERENCES vault_versions(organization_id,product,environment,key,version),
 CHECK((action='rewrap' AND previous_key_id IS NOT NULL AND previous_key_id<>key_id) OR (action<>'rewrap' AND previous_key_id IS NULL))
);
`;

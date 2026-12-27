# File Service

Independent NestJS service `files`, with its own PostgreSQL persistence and Imbria
authorization. PGlite is for disposable local/testing databases only. Do not mix
service stores. The service treats the verified `organizationId` as its tenant;
a request cannot supply one in a JSON body. Scopes are tenant-wide; this slice
does not yet implement per-object owner ACLs within a tenant.

## Contract

All endpoints are relative to `/api/v1/files` and require an authenticated
Imbria access token authorized for this service's registered audience and scope.
Tenant identity is resolved by the shared runtime. Responses have no file data
unless the content endpoint is explicitly requested.

| Method and path | Permission | Result |
| --- | --- | --- |
| POST / | files.write | 201 metadata, idempotent by creator kind/id + tenant + key |
| GET /?limit=25&offset=0 | files.read | 200 {items,limit,offset}, bounded 1–100 |
| GET /quota | files.read | 200 usedBytes, fileCount, maxBytes, maxFiles, maxFileBytes |
| GET /:id | files.read | 200 metadata |
| GET /:id/content | files.read | 200 byte attachment |
| DELETE /:id | files.write | 204, deletes content, reclaims quotas and revokes grants |
| POST /:id/grants | files.share | 201 fileId, one-time token, expiresAt |
| POST /:id/grants/redeem | files.redeem | 200 byte attachment, consumes grant |

Example upload body (canonical standard base64, not a data URL):

```json
{
  "filename": "راهنما.txt",
  "contentType": "text/plain",
  "base64": "SGVsbG8=",
  "idempotencyKey": "report-2026-12-27-1"
}
```

Metadata fields: `id` (UUID), `filename`, `contentType`, `size` (bytes),
`sha256` (lowercase hexadecimal), `createdAt` (ISO timestamp). Identical retries
return the original ID; different content/metadata for the same key yields
409, a replay after deletion yields 410. Unknown and cross-tenant IDs yield 404.
Filename must be NFC-normalized, 1–128 characters, UTF-8 roundtrippable and
contain no path separators or control characters. No filesystem path is built
from it. Declared types: PDF, PNG, JPEG, WebP, UTF-8 plain text and opaque
octet-stream. Signature checks are preliminary only.

Maximum per file is 256 KiB; per tenant 2 MiB and 32 live files. Quota writes
serialize via a usage row lock; the file insert/delete and counter update are
atomic. 409 means quota exceeded. Request-body size limit is 512 KiB at runtime.
For large files a streaming object-store API is a future extension.

## Download grants

Request body for issuing a grant: `{"expiresIn":120}` (seconds, 1–600).
The response includes the unpredictable base64url token once; only SHA-256
digest persists. Redeem with `{"token":"..."}` in the POST body, not the URL.
The caller needs `files.redeem`, belongs to the same tenant, and must target the
specific file named when issuing the grant. Grant failure returns 404 for wrong
tenant/file, expired or reused tokens. One database conditional update consumes
the grant even under concurrent requests. Grants are capped at 32 per file
within the active expiry window; expiry cleanup runs on issuance. Deleting the
file deletes grants too.

All downloads are `application/octet-stream` with attachment Content-Disposition
(RFC 5987 UTF-8 filename), private/no-store caching and nosniff. This prevents
inline execution by the file service, but is not an antivirus guarantee; files
may still be malicious if recipients open them later. A failed transfer after
grant redemption requires a fresh grant rather than silently making the token
reusable.

## Production prerequisites

This is a bounded vertical slice, not certified production file storage.
Before exposed operation: provision encrypted service-specific PostgreSQL
storage/backups, retention and deletion policies (including historical
idempotency tombstones), malware scanning/quarantine, audit events, storage
rate controls, separate object ACLs if required, native streaming uploads and a
private object store/S3 adapter for bigger workloads. Delete removes live content
but cannot promise erasure from earlier backups. No public anonymous link,
external file fetch, inline preview, or active-content execution is implemented.

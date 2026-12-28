# ADR 0003 — Billing owns money; Imbria owns live entitlement

Use a narrow product-scoped, zero-price subscription fulfillment contract.
A seller's Billing database owns immutable plan versions, invoice amounts,
subscription periods and atomic metric quotas. The seller's buyer account key
includes both the buyer organization UUID and application slug, allowing
independent products to renew separately without changing existing database keys.
Imbria maps that account and the exact Billing plan UUID to a fixed vendor plan
version via a platform-operator-authorized binding. This is separate from the
buyer's user's ACL. A tenant admin or buyer request cannot broaden the binding or impersonate the
platform-managed machine worker by creating or rotating its credential.

Write one Billing outbox event with the subscription and invoice transaction.
At dispatch, reconstruct and validate the free command from all three snapshots;
verify dedicated OAuth machine identity online and fixed issuer/audience.
Do not send payment claims, user data or secrets in the event. Lease and retry
with a stable subscription ID and exact destination binding. Imbria owns
idempotency, live policy and revocation. A receipt records successful projection,
not payment or continued access. Cross-store updates are not atomic; fail closed
until the receiving license exists, and leave bounded retry/dead state for
operator reconciliation. No historical replay, shared database, live payment
activation, or automatic charging. A future verified live settlement inbox
must be implemented separately; never promote Payment Hub sandbox settlement.

The nonproduction integration may be extended only after explicit production
and financial acceptance. Retain the proven Imbria 0.16 compatibility lane
and test the 0.20 candidate separately. The new fulfillment route needs the
matching newer IAM revision; it is not claimed available in older versions.

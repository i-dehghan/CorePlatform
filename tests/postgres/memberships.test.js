import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import { createPostgresMembershipStore } from '../../services/tenant-access/postgres-memberships.js'

test('looks up migrated Tenant memberships with a read-only PostgreSQL role', async t => {
  const connectionString = process.env.TENANT_DATABASE_URL
  assert.ok(connectionString, 'Set TENANT_DATABASE_URL for the seeded local database')
  const store = createPostgresMembershipStore(connectionString)
  t.after(() => store.close())

  const subject = 'da71a128-270b-43a8-a491-df937fed6d16'
  assert.equal(await store.lookup(subject, 'demo-a'), 'member')
  assert.equal(await store.lookup(subject, 'demo-b'), undefined)
  assert.equal(await store.lookup('unknown', 'demo-a'), undefined)

  const client = new pg.Client({ connectionString })
  await client.connect()
  t.after(() => client.end())
  const { rows } = await client.query(`
    SELECT
      has_table_privilege('tenant_access.memberships', 'SELECT') AS can_read,
      has_table_privilege('tenant_access.memberships', 'INSERT') AS can_insert,
      has_table_privilege('tenant_access.memberships', 'UPDATE') AS can_update,
      has_table_privilege('tenant_access.memberships', 'DELETE') AS can_delete
  `)
  assert.deepEqual(rows[0], {
    can_read: true, can_insert: false, can_update: false, can_delete: false,
  })
})

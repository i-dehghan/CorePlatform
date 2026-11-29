import pg from 'pg'

export function createPostgresMembershipStore(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 2000,
    statement_timeout: 2000,
    max: 5,
  })
  pool.on('error', () => console.error(JSON.stringify({ event: 'tenant_access_db_idle_error' })))
  return {
    async lookup(subject, tenantId) {
      const { rows } = await pool.query(
        'SELECT role FROM tenant_access.memberships WHERE subject_id = $1 AND tenant_id = $2',
        [subject, tenantId],
      )
      return rows[0]?.role
    },
    close: () => pool.end(),
  }
}

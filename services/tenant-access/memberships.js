const tenantIdPattern = /^[a-z0-9][a-z0-9-]{0,62}$/

export function isTenantId(value) {
  return typeof value === 'string' && tenantIdPattern.test(value)
}

export function createMembershipLookup(records) {
  if (!Array.isArray(records)) throw new TypeError('Expected an array of memberships')

  const bySubject = new Map()
  for (const { subject, tenantId, role } of records) {
    if (typeof subject !== 'string' || !subject || !isTenantId(tenantId) ||
        !['member', 'admin'].includes(role)) {
      throw new TypeError('Invalid membership record')
    }
    const memberships = bySubject.get(subject) ?? new Map()
    if (memberships.has(tenantId)) throw new TypeError('Duplicate membership record')
    memberships.set(tenantId, role)
    bySubject.set(subject, memberships)
  }
  return (subject, tenantId) => bySubject.get(subject)?.get(tenantId)
}

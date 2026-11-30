import UserSearch from './user-search.js'

export const dynamic = 'force-dynamic'

export default function Page() {
  return (
    <main>
      <h1>Next.js</h1>
      <UserSearch users={['Aria', 'Dana', 'Nima']} />
    </main>
  )
}

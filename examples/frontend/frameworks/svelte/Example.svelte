<script>
  import { onMount } from 'svelte'

  const users = ['Aria', 'Dana', 'Nima']
  let search
  let selected = $state('')
  onMount(() => {
    search.items = users
    const choose = event => { selected = event.detail.value }
    search.addEventListener('wcp-select', choose)
    return () => search.removeEventListener('wcp-select', choose)
  })
</script>

<main>
  <h1>Svelte</h1>
  <wcp-auto-complete bind:this={search}>Find a user</wcp-auto-complete>
  <output aria-label="Selected user">{selected}</output>
</main>

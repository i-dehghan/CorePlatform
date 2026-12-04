<script setup lang="ts">
type AutoComplete = HTMLElement & { items: string[] }

const search = useTemplateRef<AutoComplete>('search')
const selected = ref('')
const users = ['Aria', 'Dana', 'Nima']

useHead({ title: 'WCP Nuxt example', htmlAttrs: { lang: 'en' } })

onMounted(async () => {
  await import('@webnegah/web-components/auto-complete')
  if (search.value) search.value.items = users
})

function selectUser(event: CustomEvent<{ value: string }>) {
  selected.value = event.detail.value
}
</script>

<template>
  <main>
    <h1>Nuxt</h1>
    <wcp-auto-complete ref="search" @wcp-select="selectUser">Find a user</wcp-auto-complete>
    <output aria-label="Selected user">{{ selected }}</output>
  </main>
</template>

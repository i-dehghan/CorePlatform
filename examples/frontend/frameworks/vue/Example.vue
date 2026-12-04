<script setup>
import { ref } from 'vue'

const users = ['Aria', 'Dana', 'Nima']
const selected = ref('')
</script>

<template>
  <main>
    <h1>Vue</h1>
    <wcp-auto-complete :items.prop="users" @wcp-select="selected = $event.detail.value">
      Find a user
    </wcp-auto-complete>
    <output aria-label="Selected user">{{ selected }}</output>
  </main>
</template>

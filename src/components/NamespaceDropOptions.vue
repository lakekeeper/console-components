<template>
  <DropOptionGroup v-model="model" :options="OPTIONS" />
  <v-alert
    v-if="model.recursive"
    type="warning"
    variant="tonal"
    density="compact"
    class="mt-3"
    title="Soft-deleted content goes too">
    <RecursiveDropNotice />
  </v-alert>
</template>

<script setup lang="ts">
import DropOptionGroup, { type DropOption } from './DropOptionGroup.vue';
import RecursiveDropNotice from './RecursiveDropNotice.vue';

export type NamespaceDropChoice = { recursive: boolean; purge: boolean; force: boolean };

// One object, so the dialogs keep the shape dropNamespace takes.
const model = defineModel<NamespaceDropChoice>({ required: true });

const OPTIONS: DropOption[] = [
  {
    key: 'recursive',
    title: 'Recursive',
    on: 'Every table, view, generic table and namespace in it is deleted as well.',
    off: 'Only an empty namespace can be deleted.',
  },
  {
    key: 'purge',
    title: 'Purge data files',
    on: 'The files of what is deleted are removed from storage.',
    off: 'The files stay in storage; only the catalog entries go.',
  },
  {
    key: 'force',
    title: 'Force',
    on: 'Delete protection is ignored, and nothing waits for soft deletion.',
    off: 'Protected content stops the delete. With soft deletion, a recursive delete needs Force.',
  },
];
</script>

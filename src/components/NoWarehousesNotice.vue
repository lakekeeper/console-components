<template>
  <!-- What an empty warehouse list means, in place of a bare "no data". A user
       who sees no warehouse may have none, or no access to any. -->
  <div class="no-warehouses pa-6 text-left mx-auto">
    <div class="d-flex align-center ga-2 mb-2">
      <v-icon color="medium-emphasis">mdi-warehouse</v-icon>
      <span class="text-subtitle-1 font-weight-medium">{{ title }}</span>
    </div>
    <div class="text-body-2 text-medium-emphasis mb-3">{{ text }}</div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  /** The user may add a warehouse here, so an empty list is simply empty. */
  canCreate?: boolean;
  /** The user may not even list the project's warehouses. */
  cannotList?: boolean;
}>();

const title = computed(() =>
  props.cannotList ? 'Warehouses are not visible to you' : 'No warehouses to show',
);
const text = computed(() => {
  if (props.cannotList)
    return 'You may not list the warehouses of this project. Ask an administrator of this project for access.';
  if (props.canCreate) return 'This project has no warehouses yet. Add one to start.';
  return 'This project has no warehouses you can see: either none exist yet, or you have no access to them. Ask an administrator of this project for access.';
});
</script>

<style scoped>
.no-warehouses {
  max-width: 640px;
}
</style>

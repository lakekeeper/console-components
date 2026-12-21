<template>
  <div class="text-overline text-medium-emphasis mb-1">Options</div>
  <v-sheet border rounded class="drop-option-group">
    <template v-for="(option, i) in options" :key="option.key">
      <v-divider v-if="i > 0"></v-divider>
      <v-checkbox
        :model-value="!!model[option.key]"
        density="compact"
        hide-details
        color="error"
        class="px-3 py-1"
        @update:model-value="(v) => (model = { ...model, [option.key]: !!v })">
        <template #label>
          <div class="py-1">
            <div class="text-body-2 font-weight-medium">{{ option.title }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ model[option.key] ? option.on : option.off }}
            </div>
          </div>
        </template>
      </v-checkbox>
    </template>
  </v-sheet>
</template>

<script setup lang="ts">
// A delete dialog's options: each one names itself and says, for its current
// value, what the delete will do.
export type DropOption = { key: string; title: string; on: string; off: string };

defineProps<{ options: DropOption[] }>();
const model = defineModel<Record<string, boolean>>({ required: true });
</script>

<style scoped>
.drop-option-group :deep(.v-selection-control) {
  align-items: flex-start;
}
</style>

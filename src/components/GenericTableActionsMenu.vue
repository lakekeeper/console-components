<template>
  <v-menu v-model="menuOpen" location="bottom end" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <!-- Labelled rather than a bare cog: the glyph alone left people
           guessing. No tooltip — the word is already on screen, and a
           hover bubble repeating it would just say the same thing twice. -->
      <v-btn variant="text" size="small" prepend-icon="mdi-cog" v-bind="menuProps">Settings</v-btn>
    </template>

    <v-list density="compact" min-width="248">
      <!-- One entry for everything about the dataset itself: name, protection
           and metadata. Generic tables have no properties endpoint, so that pane
           does not appear for them. -->
      <EntitySettingsDialog
        entity-type="generic-table"
        :warehouse-id="warehouseId"
        :namespace-path="namespaceId"
        :entity-name="tableName"
        :entity-id="tableId"
        :entity-label="label"
        :metadata="genericTable"
        :protected-state="protectedState"
        :can-commit="canRename"
        :can-set-protection="canSetProtection"
        @updated="$emit('updated')"
        @protection-changed="protectedState = $event">
        <template #activator="{ props: aProps }">
          <v-list-item
            v-bind="aProps"
            prepend-icon="mdi-cog-outline"
            :title="`${label[0].toUpperCase()}${label.slice(1)} settings`"
            subtitle="Rename · protection · metadata" />
        </template>
      </EntitySettingsDialog>

      <!-- A move is its own entry rather than a field in settings: it asks for
           rights at both ends, so it can be refused when a rename is allowed. -->
      <MoveTabularDialog
        v-if="canMove"
        kind="generic-table"
        :warehouse-id="warehouseId"
        :namespace-path="namespaceId"
        :name="tableName"
        @moved="onMoved">
        <template #activator="{ props: mProps }">
          <v-list-item
            v-bind="mProps"
            prepend-icon="mdi-file-move-outline"
            :title="`Move ${label}`"
            subtitle="To another namespace" />
        </template>
      </MoveTabularDialog>

      <template v-if="canDrop">
        <v-divider class="my-1"></v-divider>
        <v-list-item
          base-color="error"
          prepend-icon="mdi-delete-outline"
          :title="`Delete ${label}`"
          @click="openDelete" />
      </template>
    </v-list>
  </v-menu>

  <!-- Delete confirmation -->
  <v-dialog v-model="deleteOpen" max-width="440">
    <v-card>
      <v-card-title class="d-flex align-center text-subtitle-1 py-3">
        <v-icon class="mr-2" color="error">mdi-delete-outline</v-icon>
        Delete {{ label }}
      </v-card-title>
      <v-divider></v-divider>
      <v-card-text>
        <p class="mb-3">
          This permanently deletes the {{ label }}
          <CopyableName :name="tableName" />
          from the catalog.
          <span class="text-error font-weight-bold">This cannot be undone.</span>
        </p>
        <v-checkbox
          v-model="purge"
          density="compact"
          hide-details
          color="error"
          label="Purge: delete all files under its location"></v-checkbox>
        <div class="text-caption text-medium-emphasis ml-10 mb-2">
          {{
            purge
              ? 'The files are deleted from storage.'
              : 'The files under its location are kept in storage.'
          }}
        </div>
        <v-text-field
          v-model="confirmName"
          class="mt-1"
          density="compact"
          variant="outlined"
          autocomplete="off"
          :label="`Type “${tableName}” to confirm`"
          :error="confirmName.length > 0 && !deleteConfirmed"></v-text-field>
        <v-alert v-if="deleteError" type="error" variant="tonal" density="compact" class="mt-3">
          {{ deleteError }}
        </v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="deleting" @click="deleteOpen = false">Cancel</v-btn>
        <v-btn
          color="error"
          variant="flat"
          :loading="deleting"
          :disabled="!deleteConfirmed"
          @click="confirmDelete">
          Delete {{ label }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useFunctions } from '@/plugins/functions';
import { useGenericTablePermissions, useConfig } from '@/composables/useCatalogPermissions';
import EntitySettingsDialog from './EntitySettingsDialog.vue';
import MoveTabularDialog from './MoveTabularDialog.vue';
import CopyableName from './CopyableName.vue';

const props = defineProps<{
  warehouseId: string;
  namespaceId: string;
  tableName: string;
  entityLabel?: string;
}>();

const label = computed(() => props.entityLabel ?? 'table');

defineEmits<{ (e: 'updated'): void }>();

const functions = useFunctions();
const router = useRouter();
const route = useRoute();
const config = useConfig();

const menuOpen = ref(false);

const genericTable = ref<Record<string, any> | null>(null);
const tableId = ref('');
const protectedState = ref(false);

const { canSetProtection, canDrop, hasPermission } = useGenericTablePermissions(
  tableId,
  props.warehouseId,
);
const canRename = computed(
  () =>
    hasPermission('rename') ||
    !config.enabledAuthentication.value ||
    !config.enabledPermissions.value,
);
// `move` is new in Lakekeeper 0.15; an older server never reports it, so the
// entry stays hidden rather than offering a call that would 403.
const canMove = computed(
  () =>
    (hasPermission('move') && hasPermission('rename')) ||
    !config.enabledAuthentication.value ||
    !config.enabledPermissions.value,
);

async function onMoved(destination: string[], movedName: string) {
  menuOpen.value = false;
  await router.replace(
    `/warehouse/${props.warehouseId}/namespace/${destination.join('\u001F')}/generic-table/${encodeURIComponent(movedName)}`,
  );
}

const deleteOpen = ref(false);
const purge = ref(false);
const deleting = ref(false);
const deleteError = ref<string | null>(null);
const confirmName = ref('');
const deleteConfirmed = computed(() => confirmName.value.trim() === props.tableName);

async function load() {
  try {
    const response = await functions.loadGenericTable(
      props.warehouseId,
      props.namespaceId,
      props.tableName,
      false,
    );
    genericTable.value = response.table ?? null;
    protectedState.value = !!response.table?.protected;
    // loadGenericTable does not return the id; resolve it via listGenericTables
    // for the permission/protection lookups which are keyed by generic_table_id.
    const list = await functions.listGenericTables(
      props.warehouseId,
      props.namespaceId,
      undefined,
      false,
    );
    const match = (list.identifiers ?? []).find(
      (g: { name: string }) => g.name === props.tableName,
    );
    tableId.value = match?.id ?? '';
  } catch (e) {
    console.error('[GenericTableActionsMenu] load failed', e);
  }
}

onMounted(load);
watch(() => [props.warehouseId, props.namespaceId, props.tableName], load);

function openDelete() {
  menuOpen.value = false;
  purge.value = false;
  deleteError.value = null;
  confirmName.value = '';
  deleteOpen.value = true;
}

async function confirmDelete() {
  deleting.value = true;
  deleteError.value = null;
  try {
    await functions.dropGenericTableWithOptions(
      props.warehouseId,
      props.namespaceId,
      props.tableName,
      { purgeRequested: purge.value },
      true,
    );
    deleteOpen.value = false;
    // Table is gone — leave the table route for its namespace.
    await router.replace({
      path: route.path.replace(/\/(generic-table|dataset)\/[^/]+$/, ''),
      query: { tab: label.value === 'dataset' ? 'datasets' : 'tables' },
    });
  } catch (e: any) {
    deleteError.value = e?.error?.message || e?.message || 'Failed to delete table';
  } finally {
    deleting.value = false;
  }
}
</script>

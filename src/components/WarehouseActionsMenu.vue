<template>
  <!-- Eager, so the settings dialog exists before the menu was ever opened: a
       details chip can open it directly. -->
  <v-menu v-model="menuOpen" location="start" offset-y="20px" eager>
    <template #activator="{ props }">
      <!-- Labelled rather than a bare cog: the glyph alone left people
           guessing. No tooltip — the word is already on screen, and a
           hover bubble repeating it would just say the same thing twice. -->
      <v-btn variant="text" size="small" prepend-icon="mdi-cog" v-bind="props">Settings</v-btn>
    </template>

    <v-list activatable density="compact">
      <v-list-item v-if="locked" disabled prepend-icon="mdi-shield-lock">
        <v-list-item-title>Managed by instance admin</v-list-item-title>
        <v-list-item-subtitle>Storage, name and protection are admin-only</v-list-item-subtitle>
      </v-list-item>

      <!-- Both entries below show and edit what was read; a refused read leaves
           them nothing but defaults, so they are not offered. -->
      <!-- No group headings: three entries with icons and subtitles read on
           their own. The app's entries follow after a divider. -->
      <!-- One entry covers the whole warehouse: name, retention, format policy,
           protection, credentials and profile — each pane saves for itself. On
           an admin-managed warehouse it still opens: the deletion profile and
           format policy stay editable, and the dialog locks the rest. -->
      <WarehouseAddDialog
        v-if="readable"
        ref="settingsRef"
        :intent="Intent.UPDATE"
        :object-type="ObjectType.CATALOG_SETTINGS"
        :process-status="processStatus"
        :save-errors="saveErrors"
        :warehouse="warehouse"
        @cancel="menuOpen = false"
        @close="$emit('close')"
        @rename-warehouse="emitRename"
        @update-catalog-settings="updateCatalogSettings"
        @storage-settings-changed="emit('storageSettingsChanged')"
        @update-credentials="updateStorageCredential"
        @update-profile="updateStorageProfile" />

      <!-- Premium maintenance actions (schedule / configure) injected by the app. -->
      <slot name="maintenance" :close="() => (menuOpen = false)"></slot>
    </v-list>
  </v-menu>
</template>

<script lang="ts" setup>
import {
  GetWarehouseResponse,
  StorageCredential,
  StorageProfile,
  TabularDeleteProfile,
} from '../gen/management/types.gen';
import { ref, computed, onMounted } from 'vue';
import { Intent, ObjectType } from '../common/enums';
import { useUserStore } from '../stores/user';

const menuOpen = ref(false);
const settingsRef = ref<{ open: (focus?: 'soft-deletion') => void } | null>(null);
/** Opens Warehouse settings without the menu; false when it is not offered. */
function openSettings(focus?: 'soft-deletion'): boolean {
  if (!settingsRef.value) return false;
  settingsRef.value.open(focus);
  return true;
}
defineExpose({ openSettings });
const userStore = useUserStore();
// Instance-admin-managed and the reader is not one: said in the menu; the
// settings dialog locks the admin-only parts itself.
const locked = computed(
  () =>
    (warehouse['managed-by'] as string) === 'instance-admin' && userStore.isInstanceAdmin !== true,
);

interface CatalogSettingsUpdate {
  deleteProfile?: TabularDeleteProfile;
  formatPolicy?: { allowed: number[]; default: number };
}

const emit = defineEmits<{
  (e: 'renameWarehouse', warehouse: string): void;
  (e: 'storageSettingsChanged'): void;
  (e: 'updateCredentials', credentials: StorageCredential | null): void;
  (
    e: 'updateProfile',
    newProfile: { profile: StorageProfile; credentials: StorageCredential | null },
  ): void;
  (e: 'updateCatalogSettings', payload: CatalogSettingsUpdate): void;
  (e: 'warehouseStatusChanged'): void;
  (e: 'close'): void;
}>();

const {
  warehouse,
  processStatus,
  readable = true,
  saveErrors = undefined,
} = defineProps<{
  warehouse: GetWarehouseResponse;
  processStatus: string;
  // False when the warehouse could not be read: `warehouse` is then defaults.
  readable?: boolean;
  // Save refusals from the parent, said in the settings dialog's panes.
  saveErrors?: { name: string; settings: string; storage: string };
}>();

onMounted(async () => {});

// None of these close the menu: that would unmount the dialog mid-edit. The
// dialog closes itself after a storage save and emits `cancel`, which is what
// takes the menu down.
function emitRename(name: string) {
  emit('renameWarehouse', name);
}

function updateStorageCredential(e: StorageCredential | null) {
  emit('updateCredentials', e);
}

function updateStorageProfile(e: {
  profile: StorageProfile;
  credentials: StorageCredential | null;
}) {
  emit('updateProfile', e);
}

function updateCatalogSettings(e: CatalogSettingsUpdate) {
  emit('updateCatalogSettings', e);
}
</script>

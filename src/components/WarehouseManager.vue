<template>
  <div
    v-if="loading"
    class="warehouse-loading d-flex flex-column align-center justify-center"
    style="height: calc(100vh - 200px)">
    <l-helix size="45" speed="2.5" color="rgb(var(--v-theme-primary))"></l-helix>
    <span class="text-caption text-medium-emphasis mt-4">Loading…</span>
  </div>
  <v-container v-else fluid class="pa-0">
    <v-toolbar class="mb-4" color="transparent" density="compact" flat>
      <template #prepend>
        <!-- Collapse/Expand Button -->
        <v-btn
          :icon="isNavigationCollapsed ? 'mdi-chevron-double-right' : 'mdi-chevron-double-left'"
          size="default"
          variant="tonal"
          color="primary"
          @click="toggleNavigation"
          class="mr-3"
          :title="isNavigationCollapsed ? 'Show navigation tree' : 'Hide navigation tree'"></v-btn>
        <v-icon>mdi-warehouse</v-icon>
      </template>
      <v-toolbar-title>
        <span class="text-subtitle-1">Warehouses</span>
      </v-toolbar-title>
      <v-spacer></v-spacer>
      <WarehouseAddDialog
        v-if="canCreateWarehouse"
        v-bind="addWarehouseProps"
        @added-warehouse="onWarehouseAdded" />
    </v-toolbar>

    <div
      v-if="canListWarehouses && warehousesLoading"
      class="warehouse-loading d-flex flex-column align-center justify-center"
      style="height: calc(100vh - 340px)">
      <l-helix size="45" speed="2.5" color="rgb(var(--v-theme-primary))"></l-helix>
      <span class="text-caption text-medium-emphasis mt-4">Loading warehouses…</span>
    </div>

    <v-data-table
      v-else-if="canListWarehouses"
      height="calc(100vh - 340px)"
      fixed-header
      :headers="headers"
      hover
      items-per-page="50"
      :items="filteredWarehouses"
      :sort-by="sortBy"
      :items-per-page-options="[
        { title: '50', value: 50 },
        { title: '100', value: 100 },
      ]">
      <template #top>
        <v-toolbar color="transparent" density="compact" flat>
          <v-spacer></v-spacer>
          <v-text-field
            v-model="searchWarehouse"
            label="Filter results"
            prepend-inner-icon="mdi-filter"
            variant="underlined"
            hide-details
            clearable></v-text-field>
        </v-toolbar>
      </template>
      <template #item.name="{ item }">
        <td @click="navigateToWarehouse(item)" style="cursor: pointer !important">
          <span style="display: flex; align-items: center">
            <component :is="getStorageIcon(item)" />
            {{ item.name }}
          </span>
        </td>
      </template>
      <template #item.status="{ item }">
        <v-chip
          :color="item.status === 'active' ? 'success' : 'warning'"
          size="small"
          :prepend-icon="item.status === 'active' ? 'mdi-check-circle' : 'mdi-pause-circle'">
          {{ item.status }}
        </v-chip>
      </template>
      <template #item.actions="{ item }">
        <!-- Admin-managed warehouses: Delete only for instance admins (the
             server refuses everyone else with "spec locked"). -->
        <DeleteConfirmDialog
          v-if="canOfferWarehouseDelete(item, item.can_delete, userStore.isInstanceAdmin)"
          type="warehouse"
          :name="item.name"
          @confirmed="deleteWarehouse(item.id)" />
      </template>
      <template #no-data>
        <NoWarehousesNotice :can-create="canCreateWarehouse">
          <WarehouseAddDialog
            v-if="canCreateWarehouse"
            v-bind="addWarehouseProps"
            @added-warehouse="onWarehouseAdded" />
        </NoWarehousesNotice>
      </template>
    </v-data-table>

    <NoWarehousesNotice v-else-if="!loading" cannot-list />
  </v-container>
</template>

<script lang="ts" setup>
import { h, onMounted, reactive, ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { helix } from 'ldrs';
import { Intent, ObjectType } from '@/common/enums';
import { GetWarehouseResponse } from '@/gen/management/types.gen';
import { useFunctions } from '@/plugins/functions';

// Registers the <l-helix> custom element. Idempotent (no-ops if another
// component, e.g. SqlExplorer, already registered it) — don't rely on
// load order between components that both use <l-helix>.
helix.register();
import { useVisualStore } from '@/stores/visual';
import { usePermissionStore } from '@/stores/permissions';
import { useUserStore } from '@/stores/user';
import { canOfferWarehouseDelete } from '@/common/warehouseManagedBy';
import { useProjectPermissions, hasAction } from '@/composables/useCatalogPermissions';
import { logError } from '@/common/errorUtils';
import { Header } from '@/common/interfaces';
import { VIcon, VImg } from 'vuetify/components';
import WarehouseAddDialog from './WarehouseAddDialog.vue';
import NoWarehousesNotice from './NoWarehousesNotice.vue';
import DeleteConfirmDialog from './DeleteConfirmDialog.vue';

// Import SVG assets
import cfIcon from '@/assets/cf.svg';
import oneLakeIcon from '@/assets/onelake.png';
import stackitLightIcon from '@/assets/stackit-mark.svg';
import stackitDarkIcon from '@/assets/stackit-mark-dark.svg';
import aliyunIcon from '@/assets/aliyun.svg';
import { isAliyunOssEndpoint } from '@/common/storageIcon';

const router = useRouter();
const functions = useFunctions();
const visual = useVisualStore();
const userStore = useUserStore();
const notify = true;

const projectId = computed(() => visual.projectSelected['project-id']);
const { loading, canCreateWarehouse, canListWarehouses } = useProjectPermissions(projectId);

const isNavigationCollapsed = computed({
  get: () => visual.isNavigationCollapsed,
  set: (value: boolean) => {
    visual.isNavigationCollapsed = value;
  },
});

const searchWarehouse = ref('');

const headers: readonly Header[] = Object.freeze([
  { title: 'Name', key: 'name', align: 'start' },
  { title: 'Status', key: 'status', align: 'center' },
  { title: 'Actions', key: 'actions', align: 'end', sortable: false },
]);

const sortBy = [{ key: 'name', order: 'asc' as const }];

const addWarehouseProps = {
  intent: Intent.CREATE,
  objectType: ObjectType.WAREHOUSE,
  processStatus: 'starting' as const,
  warehouse: undefined,
};

type GetWarehouseResponseExtended = GetWarehouseResponse & {
  actions: string[];
  can_delete?: boolean;
  'storage-credentials'?: {
    'credential-type'?: string;
  };
};

const whResponse = reactive<GetWarehouseResponseExtended[]>([]);
const warehousesLoading = ref(false);

const filteredWarehouses = computed(() => {
  if (!searchWarehouse.value || searchWarehouse.value === '') {
    return whResponse; // Returns the full list if the search is empty
  }

  const searchLower = (searchWarehouse.value || '').toLowerCase();

  return whResponse.filter((warehouse) => {
    // Matches if 'name' contains the search term
    const nameMatches = warehouse.name ? warehouse.name.toLowerCase().includes(searchLower) : false;

    // Matches if 'id' contains the search term (only if search term has UUID semantic)
    const hasUuidSemantic = /^[0-9a-f-]+$/.test(searchLower);
    const idMatches =
      warehouse.id && hasUuidSemantic ? warehouse.id.toLowerCase().includes(searchLower) : false;

    return nameMatches || idMatches;
  });
});

// Helper function to determine storage icon
function getStorageIcon(item: GetWarehouseResponseExtended) {
  const profile = item['storage-profile'];

  if (profile.type === 's3') {
    if (profile.flavor === 'aws') {
      return h(VIcon, { class: 'mr-2', color: 'orange', size: 'large' }, () => 'mdi-aws');
    }

    if (profile.endpoint?.includes('cloudflarestorage')) {
      return h(VImg, {
        class: 'mb-2 mr-2',
        src: cfIcon,
        width: 24,
      });
    }

    if (isAliyunOssEndpoint(profile.endpoint)) {
      return h(VImg, {
        class: 'mb-2 mr-2',
        src: aliyunIcon,
        width: 24,
      });
    }

    // Generic S3
    return h(VIcon, { class: 'mr-2', color: 'primary', size: 'large' }, () => 'mdi-bucket-outline');
  }

  if (profile.type === 'adls') {
    return h(
      VIcon,
      { class: 'mr-2', color: 'primary', size: 'large' },
      () => 'mdi-microsoft-azure',
    );
  }

  if (profile.type === 'onelake') {
    return h(VImg, { class: 'mb-2 mr-2', src: oneLakeIcon, width: 24 });
  }

  if (profile.type === 'gcs') {
    return h(VIcon, { class: 'mr-2', color: 'info', size: 'large' }, () => 'mdi-google-cloud');
  }

  if (profile.type === 'stackit') {
    return h(VImg, {
      class: 'mb-2 mr-2',
      src: visual.themeLight ? stackitLightIcon : stackitDarkIcon,
      width: 24,
    });
  }

  return null;
}

onMounted(async () => {
  if (canListWarehouses.value) {
    await listWarehouse();
  }
});

// Watch for permission changes and load warehouses when we get permission
watch(canListWarehouses, async (newValue) => {
  if (newValue) {
    await listWarehouse();
  }
});

async function listWarehouse() {
  warehousesLoading.value = true;
  try {
    whResponse.splice(0, whResponse.length);
    const wh = await functions.listWarehouses(false);

    Object.assign(whResponse, wh.warehouses);

    const permissionStore = usePermissionStore();

    // Batch load permissions for all warehouses in parallel
    await Promise.all(
      whResponse.map(async (warehouse) => {
        const warehouseAccess = await permissionStore.getWarehousePermissions(warehouse.id);
        warehouse.can_delete = hasAction(warehouseAccess, 'delete');
      }),
    );
  } catch (error) {
    logError('listWarehouse', error);
  } finally {
    warehousesLoading.value = false;
  }
}

async function onWarehouseAdded() {
  await listWarehouse();
  visual.refreshWarehouseList();
}

function navigateToWarehouse(item: GetWarehouseResponseExtended) {
  visual.whId = item.id;
  visual.wahrehouseName = item.name;
  router.push(`/warehouse/${item.id}`);
}

async function deleteWarehouse(id: string) {
  try {
    await functions.deleteWarehouse(id, notify);
    await listWarehouse();
    visual.refreshWarehouseList();
  } catch (error) {
    logError('deleteWarehouse', error);
  }
}

function toggleNavigation() {
  isNavigationCollapsed.value = !isNavigationCollapsed.value;
}
</script>

<style scoped>
.warehouse-loading {
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-radius: 4px;
}
</style>

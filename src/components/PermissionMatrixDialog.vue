<template>
  <v-dialog v-model="dialog" max-width="1400" scrollable>
    <template #activator="{ props: activatorProps }">
      <v-btn
        v-bind="activatorProps"
        color="primary"
        class="mr-2"
        prepend-icon="mdi-shield-check"
        variant="outlined"
        size="small">
        Evaluate
      </v-btn>
    </template>

    <v-card>
      <v-card-title
        class="text-subtitle-1 d-flex align-center justify-space-between py-3 bg-primary">
        <div class="d-flex align-center">
          <v-icon color="white" class="mr-2">mdi-matrix</v-icon>
          <span class="text-white">Permission Matrix - Evaluate Access</span>
          <v-tooltip location="bottom" max-width="400">
            <template #activator="{ props: tooltipProps }">
              <v-icon v-bind="tooltipProps" class="ml-2" size="small" color="white">
                mdi-information-outline
              </v-icon>
            </template>
            <span>
              Batch permission check across multiple users/roles and resources. Green indicates
              allowed, red indicates denied.
            </span>
          </v-tooltip>
        </div>
        <v-btn icon="mdi-close" variant="text" @click="dialog = false" color="white"></v-btn>
      </v-card-title>

      <v-divider></v-divider>

      <v-card-text class="pa-4" style="max-height: 70vh">
        <!-- Configuration Section -->
        <v-expansion-panels v-model="configPanel" class="mb-4">
          <v-expansion-panel>
            <v-expansion-panel-title>
              <v-icon class="mr-2">mdi-cog</v-icon>
              Configuration
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <v-row>
                <v-col cols="12" md="6">
                  <v-card variant="outlined" class="pa-3">
                    <v-card-subtitle class="pa-0 mb-2">
                      <v-icon size="small" class="mr-1">mdi-account-group</v-icon>
                      Identities to Check
                    </v-card-subtitle>
                    <v-select
                      v-model="selectedIdentityType"
                      :items="identityTypes"
                      item-title="label"
                      item-value="value"
                      label="Identity Type"
                      density="compact"
                      no-data-text="No identity types available"
                      @update:model-value="onIdentityTypeChange"></v-select>

                    <!-- A refused project listing is not a server without projects. -->
                    <v-alert
                      v-if="selectedIdentityType === 'role' && projectsError"
                      type="info"
                      variant="tonal"
                      density="compact"
                      icon="mdi-lock-outline"
                      class="mt-2"
                      :text="projectsError"></v-alert>

                    <!-- Project Selector for Roles -->
                    <v-select
                      v-if="selectedIdentityType === 'role' && userProjects.length > 0"
                      v-model="selectedProjectForRoles"
                      :items="userProjects"
                      item-title="project-name"
                      item-value="project-id"
                      label="Select Project"
                      density="compact"
                      clearable
                      hint="Choose a project to load roles from"
                      persistent-hint
                      class="mt-2"
                      :loading="loadingProjects"
                      no-data-text="No projects available"
                      @update:model-value="onProjectChange">
                      <template #prepend-inner>
                        <v-icon>mdi-folder-account</v-icon>
                      </template>
                      <template #item="{ props: itemProps, item }">
                        <v-list-item v-bind="itemProps">
                          <template #title>
                            <span>{{ item.raw['project-name'] }}</span>
                            <span class="text-caption text-medium-emphasis ml-2">
                              ({{ item.raw['project-id'] }})
                            </span>
                          </template>
                        </v-list-item>
                      </template>
                    </v-select>

                    <v-autocomplete
                      v-if="selectedIdentityType === 'user'"
                      v-model="selectedUsers"
                      :items="availableUsers"
                      item-title="name"
                      item-value="id"
                      label="Select Users"
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      :loading="loadingUsers"
                      :messages="usersError || undefined"
                      :no-data-text="usersError || 'No users available'">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-account</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-autocomplete>

                    <v-autocomplete
                      v-if="selectedIdentityType === 'role'"
                      v-model="selectedRoles"
                      :items="availableRoles"
                      item-title="name"
                      item-value="id"
                      label="Select Roles"
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      :loading="loadingRoles"
                      :disabled="!selectedProjectForRoles"
                      :messages="rolesError || undefined"
                      :no-data-text="rolesError || 'No roles available'"
                      :placeholder="
                        !selectedProjectForRoles ? 'Please select a project first' : ''
                      ">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-shield-account</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-autocomplete>
                  </v-card>
                </v-col>

                <v-col cols="12" md="6">
                  <v-card variant="outlined" class="pa-3">
                    <v-card-subtitle class="pa-0 mb-2">
                      <v-icon size="small" class="mr-1">mdi-database</v-icon>
                      Resources to Check
                    </v-card-subtitle>
                    <v-select
                      v-model="selectedResourceType"
                      :items="resourceTypes"
                      item-title="label"
                      item-value="value"
                      label="Resource Type"
                      density="compact"
                      no-data-text="No resource types available"
                      @update:model-value="onResourceTypeChange"></v-select>

                    <v-autocomplete
                      v-if="selectedResourceType === 'warehouse'"
                      v-model="selectedWarehouses"
                      :items="availableWarehouses"
                      item-title="name"
                      item-value="id"
                      label="Select Warehouses"
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      :loading="loadingWarehouses"
                      :messages="warehousesError || undefined"
                      :no-data-text="warehousesError || 'No warehouses available'">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-warehouse</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-autocomplete>

                    <v-combobox
                      v-if="selectedResourceType === 'namespace'"
                      v-model="selectedNamespaces"
                      :items="availableNamespaces"
                      item-title="name"
                      item-value="name"
                      label="Enter Namespace Names (e.g., my_schema)"
                      hint="Type namespace names manually"
                      persistent-hint
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      no-data-text="No namespaces available">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-folder-outline</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-combobox>

                    <v-combobox
                      v-if="selectedResourceType === 'table'"
                      v-model="selectedTables"
                      :items="availableTables"
                      item-title="name"
                      item-value="name"
                      label="Enter Table Names (e.g., my_schema.my_table)"
                      hint="Type fully qualified table names (namespace.table)"
                      persistent-hint
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      no-data-text="No tables available">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-table</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-combobox>

                    <v-combobox
                      v-if="selectedResourceType === 'view'"
                      v-model="selectedViews"
                      :items="availableViews"
                      item-title="name"
                      item-value="name"
                      label="Enter View Names (e.g., my_schema.my_view)"
                      hint="Type fully qualified view names (namespace.view)"
                      persistent-hint
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      no-data-text="No views available">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-eye-outline</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-combobox>

                    <v-combobox
                      v-if="selectedResourceType === 'generic-table'"
                      v-model="selectedGenericTables"
                      :items="availableGenericTables"
                      item-title="name"
                      item-value="name"
                      label="Enter Generic Table Names (e.g., my_schema.my_table)"
                      hint="Type fully qualified generic table names (namespace.name)"
                      persistent-hint
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      no-data-text="No generic tables available">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">
                          <v-icon start size="small">mdi-table-multiple</v-icon>
                          {{ item.title }}
                        </v-chip>
                      </template>
                    </v-combobox>

                    <v-select
                      v-model="selectedActions"
                      :items="availableActions"
                      label="Actions to Check"
                      multiple
                      chips
                      closable-chips
                      density="compact"
                      no-data-text="No actions available">
                      <template #chip="{ props: chipProps, item }">
                        <v-chip v-bind="chipProps" size="small">{{ item.title }}</v-chip>
                      </template>
                    </v-select>
                  </v-card>
                </v-col>
              </v-row>

              <v-row class="mt-2">
                <v-col>
                  <v-btn
                    color="primary"
                    prepend-icon="mdi-matrix"
                    :disabled="!canRunMatrix"
                    :loading="loading"
                    @click="loadMatrix">
                    Run Permission Check
                  </v-btn>
                  <v-btn variant="text" class="ml-2" @click="clearSelection">Clear</v-btn>
                </v-col>
              </v-row>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>

        <!-- Results Section -->
        <div v-if="matrixResults.length > 0" class="mt-4">
          <v-alert type="info" variant="tonal" density="compact" class="mb-4">
            Showing {{ matrixResults.length }} permission checks. Checked
            {{ totalChecks }} permissions in {{ checkDuration }}ms.
          </v-alert>

          <!-- Matrix Table -->
          <v-card variant="outlined">
            <div class="table-wrapper" style="overflow-x: auto">
              <table class="permission-matrix-table">
                <thead>
                  <tr>
                    <th class="sticky-col">
                      <div class="header-cell">Identity</div>
                    </th>
                    <th v-for="resource in uniqueResources" :key="resource" class="resource-header">
                      <div class="header-cell">
                        <v-icon size="small" class="mr-1">{{ getResourceIcon(resource) }}</v-icon>
                        <div class="text-truncate" style="max-width: 150px">{{ resource }}</div>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="identity in uniqueIdentities" :key="identity">
                    <td class="sticky-col identity-cell">
                      <div class="d-flex align-center">
                        <v-icon size="small" class="mr-2">{{ getIdentityIcon(identity) }}</v-icon>
                        <span class="text-truncate" style="max-width: 200px">{{ identity }}</span>
                      </div>
                    </td>
                    <td
                      v-for="resource in uniqueResources"
                      :key="`${identity}-${resource}`"
                      class="permission-cell">
                      <div class="permission-grid">
                        <v-tooltip
                          v-for="result in getPermissionResults(identity, resource)"
                          :key="result.action"
                          location="top">
                          <template #activator="{ props: tooltipProps }">
                            <v-chip
                              v-bind="tooltipProps"
                              :color="result.allowed ? 'success' : 'error'"
                              size="x-small"
                              class="ma-1">
                              <v-icon size="x-small" start>
                                {{ result.allowed ? 'mdi-check' : 'mdi-close' }}
                              </v-icon>
                              {{ result.action }}
                            </v-chip>
                          </template>
                          <span>
                            {{ result.action }}: {{ result.allowed ? 'Allowed' : 'Denied' }}
                          </span>
                        </v-tooltip>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </v-card>

          <!-- Summary Statistics -->
          <v-row class="mt-4">
            <v-col cols="12" md="4">
              <v-card variant="outlined">
                <v-card-text class="text-center">
                  <v-icon size="large" color="success">mdi-check-circle</v-icon>
                  <div class="text-h4 mt-2">{{ allowedCount }}</div>
                  <div class="text-caption">Allowed</div>
                </v-card-text>
              </v-card>
            </v-col>
            <v-col cols="12" md="4">
              <v-card variant="outlined">
                <v-card-text class="text-center">
                  <v-icon size="large" color="error">mdi-close-circle</v-icon>
                  <div class="text-h4 mt-2">{{ deniedCount }}</div>
                  <div class="text-caption">Denied</div>
                </v-card-text>
              </v-card>
            </v-col>
            <v-col cols="12" md="4">
              <v-card variant="outlined">
                <v-card-text class="text-center">
                  <v-icon size="large" color="primary">mdi-percent</v-icon>
                  <div class="text-h4 mt-2">{{ allowedPercentage }}%</div>
                  <div class="text-caption">Access Rate</div>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
        </div>

        <v-alert v-else-if="!loading" type="info" variant="tonal" class="mt-4">
          Configure identities, resources, and actions above, then click "Run Permission Check" to
          generate the matrix.
        </v-alert>
      </v-card-text>

      <v-divider></v-divider>

      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="dialog = false">Close</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, computed, inject, watch } from 'vue';
import { compareByName } from '@/common/resourceOrdering';
import type { GetWarehouseResponse, User, Role } from '@/gen/management/types.gen';
import { permissionActions } from '@/common/permissionActions';
import { toPrincipal } from '@/common/principal';
import { isForbiddenError } from '@/common/errorUtils';
import { tagRefusal } from '@/composables/useTagRights';
import { answerableCatalogActions } from '@/composables/useGrants';
import { useVisualStore } from '@/stores/visual';

const functions = inject<any>('functions');
const visual = useVisualStore();

// Dialog state
const dialog = ref(false);

// State
const loading = ref(false);
const loadingUsers = ref(false);
const loadingRoles = ref(false);
const loadingWarehouses = ref(false);
const loadingProjects = ref(false);
const configPanel = ref([0]); // Open by default

// Identity selection
const selectedIdentityType = ref<'user' | 'role'>('user');
const selectedUsers = ref<string[]>([]);
const selectedRoles = ref<string[]>([]);
const availableUsers = ref<User[]>([]);
// Each picker's own refusal, so a list the reader may not see does not read as
// an empty one.
const usersError = ref('');
const rolesError = ref('');
const warehousesError = ref('');
const projectsError = ref('');
function listRefusal(error: any, what: string): string {
  return isForbiddenError(error)
    ? `You are not allowed to list ${what}.`
    : tagRefusal(error, `list ${what}`);
}
const selectedProjectForRoles = ref<string | null>(null);
const userProjects = ref<Array<{ 'project-id': string; 'project-name': string }>>([]);
const availableRoles = ref<Role[]>([]);

// Resource selection
const selectedResourceType = ref<
  'warehouse' | 'namespace' | 'table' | 'view' | 'generic-table' | 'server' | 'project'
>('warehouse');
const selectedWarehouses = ref<string[]>([]);
const availableWarehouses = ref<Array<{ id: string; name: string }>>([]);
const selectedNamespaces = ref<string[]>([]);
const availableNamespaces = ref<Array<{ name: string }>>([]);
const selectedTables = ref<string[]>([]);
const availableTables = ref<Array<{ name: string; namespace: string }>>([]);
const selectedViews = ref<string[]>([]);
const availableViews = ref<Array<{ name: string; namespace: string }>>([]);
const selectedGenericTables = ref<string[]>([]);
const availableGenericTables = ref<Array<{ name: string; namespace: string }>>([]);
const selectedActions = ref<string[]>([]);

// Results
const matrixResults = ref<
  Array<{
    identity: string;
    identityType: 'user' | 'role';
    resource: string;
    resourceType: string;
    action: string;
    allowed: boolean;
  }>
>([]);
const checkDuration = ref(0);
const totalChecks = ref(0);

// Configuration options
const identityTypes = [
  { label: 'Users', value: 'user' },
  { label: 'Roles', value: 'role' },
];

const resourceTypes = [
  { label: 'Warehouses', value: 'warehouse' },
  { label: 'Namespaces', value: 'namespace' },
  { label: 'Tables', value: 'table' },
  { label: 'Views', value: 'view' },
  { label: 'Generic Tables', value: 'generic-table' },
  { label: 'Server', value: 'server' },
  { label: 'Project', value: 'project' },
];

const warehouseActions: string[] = permissionActions.catalogWarehouseActions.map((a) => a.action);

const serverActions: string[] = permissionActions.catalogServerActions.map((a) => a.action);

const projectActions: string[] = permissionActions.catalogProjectActions.map((a) => a.action);

const namespaceActions: string[] = permissionActions.catalogNamespaceActions.map((a) => a.action);

const tableActions: string[] = permissionActions.catalogTableActions.map((a) => a.action);

const viewActions: string[] = permissionActions.catalogViewActions.map((a) => a.action);

const genericTableActions: string[] = permissionActions.catalogGenericTableActions.map(
  (a) => a.action,
);

// Computed
// The subtree grant actions are left out where the authorizer keeps its own
// grants: the operations behind them answer 501 there, so "allowed" would
// promise something the server refuses.
const availableActions = computed(() =>
  answerableCatalogActions(actionsForType(), visual.getServerInfo()?.['authz-backend']),
);

function actionsForType(): string[] {
  if (selectedResourceType.value === 'warehouse') {
    return warehouseActions;
  } else if (selectedResourceType.value === 'namespace') {
    return namespaceActions;
  } else if (selectedResourceType.value === 'table') {
    return tableActions;
  } else if (selectedResourceType.value === 'view') {
    return viewActions;
  } else if (selectedResourceType.value === 'generic-table') {
    return genericTableActions;
  } else if (selectedResourceType.value === 'server') {
    return serverActions;
  } else if (selectedResourceType.value === 'project') {
    return projectActions;
  }
  return [];
}

const canRunMatrix = computed(() => {
  const hasIdentities =
    (selectedIdentityType.value === 'user' && selectedUsers.value.length > 0) ||
    (selectedIdentityType.value === 'role' && selectedRoles.value.length > 0);

  const hasResources =
    selectedResourceType.value === 'server' ||
    selectedResourceType.value === 'project' ||
    (selectedResourceType.value === 'warehouse' && selectedWarehouses.value.length > 0) ||
    (selectedResourceType.value === 'namespace' && selectedNamespaces.value.length > 0) ||
    (selectedResourceType.value === 'table' && selectedTables.value.length > 0) ||
    (selectedResourceType.value === 'view' && selectedViews.value.length > 0) ||
    (selectedResourceType.value === 'generic-table' && selectedGenericTables.value.length > 0);

  const hasActions = selectedActions.value.length > 0;

  return hasIdentities && hasResources && hasActions;
});

const uniqueIdentities = computed(() => {
  return [...new Set(matrixResults.value.map((r) => r.identity))];
});

const uniqueResources = computed(() => {
  return [...new Set(matrixResults.value.map((r) => r.resource))];
});

const allowedCount = computed(() => {
  return matrixResults.value.filter((r) => r.allowed).length;
});

const deniedCount = computed(() => {
  return matrixResults.value.filter((r) => !r.allowed).length;
});

const allowedPercentage = computed(() => {
  if (matrixResults.value.length === 0) return 0;
  return Math.round((allowedCount.value / matrixResults.value.length) * 100);
});

// Methods
function getPermissionResults(identity: string, resource: string) {
  return matrixResults.value.filter((r) => r.identity === identity && r.resource === resource);
}

function getResourceIcon(resource: string) {
  if (resource.toLowerCase().includes('warehouse')) return 'mdi-warehouse';
  if (resource.toLowerCase().includes('server')) return 'mdi-server';
  if (resource.toLowerCase().includes('project')) return 'mdi-folder';
  return 'mdi-cube-outline';
}

function getIdentityIcon(identity: string) {
  const isRole = matrixResults.value.some(
    (r) => r.identity === identity && r.identityType === 'role',
  );
  return isRole ? 'mdi-shield-account' : 'mdi-account';
}

async function onIdentityTypeChange() {
  selectedUsers.value = [];
  selectedRoles.value = [];
  selectedProjectForRoles.value = null;

  if (selectedIdentityType.value === 'user') {
    await loadUsers();
  } else {
    await loadProjects();
  }
}

async function onProjectChange() {
  selectedRoles.value = [];
  if (selectedProjectForRoles.value) {
    await loadRoles();
  }
}

async function onResourceTypeChange() {
  selectedWarehouses.value = [];
  selectedNamespaces.value = [];
  selectedTables.value = [];
  selectedViews.value = [];
  selectedGenericTables.value = [];
  selectedActions.value = [];

  if (selectedResourceType.value === 'warehouse') {
    await loadWarehouses();
  }
}

async function loadUsers() {
  if (!functions) return;
  try {
    loadingUsers.value = true;
    usersError.value = '';
    const result = await functions.listUser();
    availableUsers.value = result.users || [];
  } catch (error) {
    availableUsers.value = [];
    usersError.value = listRefusal(error, 'users');
  } finally {
    loadingUsers.value = false;
  }
}

async function loadProjects() {
  if (!functions) return;
  try {
    loadingProjects.value = true;
    projectsError.value = '';
    const projects = await functions.loadProjectList();
    userProjects.value = projects || [];

    // Auto-select logic
    if (!selectedProjectForRoles.value && projects.length > 0) {
      if (projects.length === 1) {
        // Only one project - auto-select it
        selectedProjectForRoles.value = projects[0]['project-id'];
        await loadRoles();
      }
    }
  } catch (error) {
    userProjects.value = [];
    projectsError.value = isForbiddenError(error)
      ? 'You are not permitted to list projects.'
      : tagRefusal(error, 'list projects');
  } finally {
    loadingProjects.value = false;
  }
}

async function loadRoles() {
  if (!functions || !selectedProjectForRoles.value) return;
  try {
    loadingRoles.value = true;
    rolesError.value = '';
    // Use searchRole with empty search to get all roles for the project
    const searchRequest = {
      search: '',
      'project-id': selectedProjectForRoles.value,
    };
    const roles = await functions.searchRole(searchRequest);
    availableRoles.value = roles || [];
  } catch (error) {
    availableRoles.value = [];
    rolesError.value = listRefusal(error, 'roles in this project');
  } finally {
    loadingRoles.value = false;
  }
}

async function loadWarehouses() {
  if (!functions) return;
  try {
    loadingWarehouses.value = true;
    warehousesError.value = '';
    const result = await functions.listWarehouses();
    availableWarehouses.value = (result.warehouses ?? [])
      .map(({ id, name }: GetWarehouseResponse) => ({ id, name }))
      .sort(compareByName);
  } catch (error) {
    availableWarehouses.value = [];
    warehousesError.value = listRefusal(error, 'warehouses');
  } finally {
    loadingWarehouses.value = false;
  }
}

async function loadMatrix() {
  if (!functions || !canRunMatrix.value) return;

  try {
    loading.value = true;
    matrixResults.value = [];

    const startTime = Date.now();

    const checks: Array<any> = [];
    let checkId = 0;

    const identities =
      selectedIdentityType.value === 'user'
        ? selectedUsers.value.map((id) => ({ type: 'user', id }))
        : selectedRoles.value.map((id) => ({ type: 'role', id }));

    let resources: Array<{ type: string; id: string; name: string; namespace?: string }> = [];

    if (selectedResourceType.value === 'server') {
      resources = [{ type: 'server', id: 'server', name: 'Server' }];
    } else if (selectedResourceType.value === 'project') {
      resources = [{ type: 'project', id: 'project', name: 'Project' }];
    } else if (selectedResourceType.value === 'warehouse') {
      resources = selectedWarehouses.value.map((id) => {
        const wh = availableWarehouses.value.find((w) => w.id === id);
        return { type: 'warehouse', id, name: wh?.name || id };
      });
    } else if (selectedResourceType.value === 'namespace') {
      resources = selectedNamespaces.value.map((name) => ({
        type: 'namespace',
        id: name,
        name: name,
      }));
    } else if (selectedResourceType.value === 'table') {
      resources = selectedTables.value.map((name) => {
        const parts = name.split('.');
        return {
          type: 'table',
          id: name,
          name: parts[parts.length - 1],
          namespace: parts.slice(0, -1).join('.'),
        };
      });
    } else if (selectedResourceType.value === 'view') {
      resources = selectedViews.value.map((name) => {
        const parts = name.split('.');
        return {
          type: 'view',
          id: name,
          name: parts[parts.length - 1],
          namespace: parts.slice(0, -1).join('.'),
        };
      });
    } else if (selectedResourceType.value === 'generic-table') {
      resources = selectedGenericTables.value.map((name) => {
        const parts = name.split('.');
        return {
          type: 'generic-table',
          id: name,
          name: parts[parts.length - 1],
          namespace: parts.slice(0, -1).join('.'),
        };
      });
    }

    for (const identity of identities) {
      for (const resource of resources) {
        for (const action of selectedActions.value) {
          const check: any = {
            id: `check-${checkId++}`,
            identity: toPrincipal(selectedIdentityType.value, identity.id),
          };

          // Convert action string to action object format
          const actionObj = { action };

          if (resource.type === 'warehouse') {
            check.operation = {
              warehouse: {
                action: actionObj,
                'warehouse-id': resource.id,
              },
            };
          } else if (resource.type === 'namespace') {
            check.operation = {
              namespace: {
                action: actionObj,
                namespace: resource.name,
                'warehouse-id': null,
              },
            };
          } else if (resource.type === 'table') {
            check.operation = {
              table: {
                action: actionObj,
                namespace: resource.namespace,
                table: resource.name,
                'warehouse-id': null,
              },
            };
          } else if (resource.type === 'view') {
            check.operation = {
              view: {
                action: actionObj,
                namespace: resource.namespace,
                view: resource.name,
                'warehouse-id': null,
              },
            };
          } else if (resource.type === 'generic-table') {
            check.operation = {
              'generic-table': {
                action: actionObj,
                namespace: resource.namespace,
                table: resource.name,
                'warehouse-id': null,
              },
            };
          } else if (resource.type === 'server') {
            check.operation = {
              server: {
                action: actionObj,
              },
            };
          } else if (resource.type === 'project') {
            check.operation = {
              project: {
                action: actionObj,
                'project-id': null,
              },
            };
          }

          checks.push({
            ...check,
            _metadata: {
              identityId: identity.id,
              identityType: selectedIdentityType.value,
              resourceId: resource.id,
              resourceName: resource.name,
              resourceType: resource.type,
              action,
            },
          });
        }
      }
    }

    totalChecks.value = checks.length;

    const results = await functions.batchCheckActions(checks, false, false);

    matrixResults.value = results.map((result: any, index: number) => {
      const metadata = checks[index]._metadata;
      return {
        identity: metadata.identityId,
        identityType: metadata.identityType,
        resource: metadata.resourceName,
        resourceType: metadata.resourceType,
        action: metadata.action,
        allowed: result.allowed,
      };
    });

    checkDuration.value = Date.now() - startTime;

    configPanel.value = [];
  } catch (error) {
    console.error('Failed to load permission matrix:', error);
    functions?.handleError(error, 'loadMatrix', true);
  } finally {
    loading.value = false;
  }
}

function clearSelection() {
  selectedUsers.value = [];
  selectedRoles.value = [];
  selectedProjectForRoles.value = null;
  selectedWarehouses.value = [];
  selectedNamespaces.value = [];
  selectedTables.value = [];
  selectedViews.value = [];
  selectedGenericTables.value = [];
  selectedActions.value = [];
  matrixResults.value = [];
}

// Load initial data when dialog opens
watch(dialog, async (isOpen) => {
  if (isOpen) {
    await loadUsers();
    await loadWarehouses();
    if (selectedIdentityType.value === 'role') {
      await loadProjects();
    }
  }
});
</script>

<style scoped>
.permission-matrix-table {
  width: 100%;
  border-collapse: collapse;
  background: rgb(var(--v-theme-surface));
}

.permission-matrix-table th,
.permission-matrix-table td {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  padding: 8px;
  text-align: left;
  vertical-align: top;
}

.permission-matrix-table thead th {
  background-color: rgb(var(--v-theme-surface-light));
  font-weight: 600;
  position: sticky;
  top: 0;
  z-index: 2;
}

.sticky-col {
  position: sticky;
  left: 0;
  background-color: rgb(var(--v-theme-surface-bright));
  z-index: 1;
  min-width: 200px;
  font-weight: 500;
}

.permission-matrix-table thead .sticky-col {
  z-index: 3;
  background-color: rgb(var(--v-theme-surface-light));
}

.header-cell {
  display: flex;
  align-items: center;
  gap: 4px;
}

.resource-header {
  min-width: 180px;
}

.identity-cell {
  background-color: rgb(var(--v-theme-surface-bright));
}

.permission-cell {
  min-width: 180px;
  max-width: 300px;
}

.permission-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.table-wrapper {
  max-height: 600px;
  overflow: auto;
}
</style>

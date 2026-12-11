<template>
  <!-- `.v-window` sets `overflow: hidden`, so the tabs window clips instead of
       letting the page scroll: every tab has to own its scroll region. Height
       comes from the tab item (the page gives it `height: 100%`), never from
       viewport arithmetic — the chrome above this is not a constant. -->
  <v-container fluid class="pa-6 details-scroll">
    <!-- A refused read is said in place of the page: the defaults below would
         otherwise read as an active, unprotected S3 warehouse with no bucket. -->
    <v-alert v-if="readError" type="info" variant="tonal" density="compact" icon="mdi-lock-outline">
      {{ readError }}
    </v-alert>
    <v-row v-else>
      <!-- General Information Section -->
      <v-col cols="12">
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="bg-surface-light d-flex align-center">
            <v-icon icon="mdi-information-outline" class="mr-2" color="primary"></v-icon>
            General Information
          </v-card-title>
          <v-card-text>
            <v-row dense>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Warehouse ID</div>
                <div class="d-flex align-center mt-2">
                  <v-chip size="small" variant="outlined" class="mr-2">
                    {{ warehouse.id }}
                  </v-chip>
                  <v-btn
                    icon="mdi-content-copy"
                    size="x-small"
                    variant="text"
                    @click="copyToClipboard(warehouse.id)"></v-btn>
                </div>
              </v-col>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Project ID</div>
                <div class="d-flex align-center mt-2">
                  <v-chip size="small" variant="outlined" class="mr-2">
                    {{ warehouse['project-id'] }}
                  </v-chip>
                  <v-btn
                    icon="mdi-content-copy"
                    size="x-small"
                    variant="text"
                    @click="copyToClipboard(warehouse['project-id'])"></v-btn>
                </div>
              </v-col>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Status</div>
                <div class="mt-2 d-flex align-center gap-2">
                  <v-chip
                    :color="warehouse.status === 'active' ? 'success' : 'warning'"
                    size="small"
                    :prepend-icon="
                      warehouse.status === 'active' ? 'mdi-check-circle' : 'mdi-pause-circle'
                    ">
                    {{ warehouse.status }}
                  </v-chip>
                  <!--v-btn
                v-if="warehouse.status === 'active' && canDeactivate"
                size="x-small"
                color="warning"
                variant="outlined"
                prepend-icon="mdi-pause"
                @click="deactivateWarehouse">
                Deactivate
              </v-btn>
              <v-btn
                v-if="warehouse.status === 'inactive' && canActivate"
                size="x-small"
                color="success"
                variant="outlined"
                prepend-icon="mdi-play"
                @click="activateWarehouse">
                Activate
              </v-btn-->
                </div>
              </v-col>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Delete Protection</div>
                <div class="mt-2">
                  <v-chip
                    :color="warehouse.protected ? 'success' : 'default'"
                    size="small"
                    :prepend-icon="warehouse.protected ? 'mdi-lock' : 'mdi-lock-open-outline'">
                    {{ warehouse.protected ? 'Enabled' : 'Disabled' }}
                  </v-chip>
                </div>
              </v-col>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Managed by</div>
                <div class="mt-2 d-flex align-center" style="gap: 8px">
                  <v-chip
                    :color="managedBy === 'instance-admin' ? 'primary' : 'default'"
                    size="small"
                    :prepend-icon="
                      managedBy === 'instance-admin' ? 'mdi-shield-account' : 'mdi-account'
                    ">
                    {{ managedBy === 'instance-admin' ? 'Instance admin' : 'Self-managed' }}
                  </v-chip>
                </div>
                <v-alert
                  v-if="isManagedLocked"
                  type="info"
                  variant="tonal"
                  density="compact"
                  class="mt-2">
                  This warehouse is managed by an instance administrator. Rename, deletion, storage
                  and credentials, status and protection are restricted to instance admins.
                </v-alert>
              </v-col>
              <v-col v-if="allowedFormatVersions.length > 0" cols="12">
                <div class="text-overline text-medium-emphasis">
                  Iceberg allowed format versions
                </div>
                <div class="mt-2 d-flex" style="gap: 6px; flex-wrap: wrap">
                  <v-chip
                    v-for="v in allowedFormatVersions"
                    :key="v"
                    size="small"
                    variant="tonal"
                    color="primary">
                    v{{ v }}
                  </v-chip>
                </div>
              </v-col>
              <v-col v-if="resolvedDefaultFormatVersion !== null" cols="12">
                <div class="text-overline text-medium-emphasis">Iceberg default format version</div>
                <div class="mt-2">
                  <v-chip size="small" variant="outlined" color="primary">
                    v{{ resolvedDefaultFormatVersion }}
                  </v-chip>
                </div>
              </v-col>
              <v-col cols="12" sm="6" md="4">
                <div class="text-overline text-medium-emphasis">Deletion profile</div>
                <div class="mt-2 d-flex align-center" style="gap: 8px">
                  <!-- Where people look for the switch, so it opens the settings
                       that change it. Not admin-only on a managed warehouse. -->
                  <v-chip
                    :color="warehouse['delete-profile'].type === 'hard' ? 'error' : 'info'"
                    link
                    title="Change the deletion profile in Warehouse settings"
                    size="small"
                    @click="openDeletionSettings">
                    {{ warehouse['delete-profile'].type }}
                  </v-chip>
                  <span
                    v-if="warehouse['delete-profile'].type === 'soft'"
                    class="text-body-2 text-medium-emphasis">
                    expires after
                    {{ formatSeconds(warehouse['delete-profile']['expiration-seconds']) }}
                  </span>
                </div>
              </v-col>
              <v-col v-if="warehouse.id" cols="12">
                <EntityTagsChips
                  scope="warehouse"
                  :warehouse-id="warehouse.id"
                  :entity-id="warehouse.id"
                  manageable />
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </v-col>

      <!-- Storage: one card. The provider block and the layout describe the
             same profile, and splitting them made the layout read as a
             separate subject. Full width because these rows are wide. -->
      <v-col cols="12">
        <v-card variant="outlined">
          <v-card-title class="bg-surface-light d-flex align-center">
            <template v-if="storageType === 's3'">
              <v-icon icon="mdi-aws" class="mr-2" color="orange"></v-icon>
              Amazon S3 Storage Configuration
            </template>
            <template v-else-if="storageType === 'adls'">
              <v-icon icon="mdi-microsoft-azure" class="mr-2" color="primary"></v-icon>
              Azure Data Lake Storage Configuration
            </template>
            <template v-else-if="storageType === 'onelake'">
              <v-img :src="oneLakeIcon" width="22" height="22" class="mr-2" />
              Microsoft OneLake Configuration
            </template>
            <template v-else-if="storageType === 'gcs'">
              <v-icon icon="mdi-google-cloud" class="mr-2" color="info"></v-icon>
              Google Cloud Storage Configuration
            </template>
            <template v-else-if="storageType === 'stackit'">
              <v-img :src="stackitIcon" width="90" height="15" class="mr-2" />
              Object Storage Configuration
            </template>
          </v-card-title>
          <v-card-text>
            <v-row dense>
              <template v-if="storageType === 's3'">
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Bucket</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].bucket }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Key Prefix</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['key-prefix'] || '-' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Region</div>
                  <div class="mt-2">
                    <v-chip size="small" variant="tonal">
                      {{ warehouse['storage-profile'].region }}
                    </v-chip>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile'].endpoint">
                  <div class="text-overline text-medium-emphasis">Endpoint</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].endpoint }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Assume Role ARN</div>
                  <div class="text-body-2 text-mono mt-2">
                    {{ warehouse['storage-profile']['assume-role-arn'] || '-' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile']['sts-enabled']">
                  <div class="text-overline text-medium-emphasis">STS Role ARN</div>
                  <div class="text-body-2 text-mono mt-2">
                    {{ warehouse['storage-profile']['sts-role-arn'] || '-' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile']['sts-enabled']">
                  <div class="text-overline text-medium-emphasis">STS Endpoint</div>
                  <div class="text-body-2 text-mono mt-2">
                    {{ warehouse['storage-profile']['sts-endpoint'] || 'Same as S3 endpoint' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Path Style Access</div>
                  <div class="mt-2">
                    <v-icon
                      :icon="
                        warehouse['storage-profile']['path-style-access']
                          ? 'mdi-check-circle'
                          : 'mdi-close-circle'
                      "
                      :color="
                        warehouse['storage-profile']['path-style-access'] ? 'success' : 'default'
                      "
                      size="small"></v-icon>
                    <span class="d-sr-only">
                      {{
                        warehouse['storage-profile']['path-style-access'] ? 'Enabled' : 'Disabled'
                      }}
                    </span>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">STS Enabled</div>
                  <div class="mt-2">
                    <v-icon
                      :icon="
                        warehouse['storage-profile']['sts-enabled']
                          ? 'mdi-check-circle'
                          : 'mdi-close-circle'
                      "
                      :color="warehouse['storage-profile']['sts-enabled'] ? 'success' : 'default'"
                      size="small"></v-icon>
                    <span class="d-sr-only">
                      {{ warehouse['storage-profile']['sts-enabled'] ? 'Enabled' : 'Disabled' }}
                    </span>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile'].flavor">
                  <div class="text-overline text-medium-emphasis">Flavor</div>
                  <div class="text-body-1 mt-2">
                    {{ warehouse['storage-profile'].flavor }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Alternative Protocols (s3a)</div>
                  <div class="mt-2">
                    <v-icon
                      :icon="
                        warehouse['storage-profile']['allow-alternative-protocols']
                          ? 'mdi-check-circle'
                          : 'mdi-close-circle'
                      "
                      :color="
                        warehouse['storage-profile']['allow-alternative-protocols']
                          ? 'success'
                          : 'default'
                      "
                      size="small"></v-icon>
                    <span class="d-sr-only">
                      {{
                        warehouse['storage-profile']['allow-alternative-protocols']
                          ? 'Enabled'
                          : 'Disabled'
                      }}
                    </span>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Object Tagging</div>
                  <div class="mt-2">
                    <v-icon
                      :icon="
                        warehouse['storage-profile']['allow-object-tagging']
                          ? 'mdi-check-circle'
                          : 'mdi-close-circle'
                      "
                      :color="
                        warehouse['storage-profile']['allow-object-tagging'] ? 'success' : 'default'
                      "
                      size="small"></v-icon>
                    <span class="d-sr-only">
                      {{
                        warehouse['storage-profile']['allow-object-tagging']
                          ? 'Enabled'
                          : 'Disabled'
                      }}
                    </span>
                  </div>
                </v-col>
              </template>
              <template v-else-if="storageType === 'adls'">
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Account Name</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['account-name'] }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Filesystem</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].filesystem }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Key Prefix</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['key-prefix'] || '-' }}
                  </div>
                </v-col>
              </template>
              <template v-else-if="storageType === 'onelake'">
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Workspace ID</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['workspace-id'] }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Lakehouse ID</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['lakehouse-id'] }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6">
                  <div class="text-overline text-medium-emphasis">Top-level folder</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['top-level-folder'] || 'Files' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6">
                  <div class="text-overline text-medium-emphasis">Directory path</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['directory-rel-path'] || '-' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6">
                  <div class="text-overline text-medium-emphasis">Endpoint mode</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['endpoint-mode']?.type || 'default' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6">
                  <div class="text-overline text-medium-emphasis">SAS enabled</div>
                  <div class="text-body-1 mt-2">
                    <v-chip
                      size="small"
                      :color="warehouse['storage-profile']['sas-enabled'] ? 'success' : 'default'"
                      variant="tonal">
                      {{ warehouse['storage-profile']['sas-enabled'] ? 'Yes' : 'No' }}
                    </v-chip>
                  </div>
                </v-col>
              </template>
              <template v-else-if="storageType === 'gcs'">
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Bucket</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].bucket }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Key Prefix</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['key-prefix'] || '-' }}
                  </div>
                </v-col>
              </template>
              <template v-else-if="storageType === 'stackit'">
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Bucket</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].bucket }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Key Prefix</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile']['key-prefix'] || '-' }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Region</div>
                  <div class="mt-2">
                    <v-chip size="small" variant="outlined">
                      {{ warehouse['storage-profile'].region }}
                    </v-chip>
                  </div>
                </v-col>
                <!-- The service is half of what resolves the endpoint, so it sits
                     beside the region — but only while it is what resolves it: an
                     endpoint override supersedes it, and showing an ignored value
                     next to the thing overriding it would read as a conflict. -->
                <v-col cols="12" sm="6" md="4" v-if="!warehouse['storage-profile'].endpoint">
                  <div class="text-overline text-medium-emphasis">Storage Service</div>
                  <div class="mt-2">
                    <v-chip size="small" variant="outlined">
                      {{
                        warehouse['storage-profile']['storage-service'] === 'data-platform'
                          ? 'Data Platform'
                          : 'Object Storage'
                      }}
                    </v-chip>
                  </div>
                </v-col>
                <!-- Absent is the normal case: the endpoint is derived from the
                     region and the storage service, so showing it only when
                     overridden says something. -->
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile'].endpoint">
                  <div class="text-overline text-medium-emphasis">Endpoint Override</div>
                  <div class="text-body-1 text-mono mt-2">
                    {{ warehouse['storage-profile'].endpoint }}
                  </div>
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                  v-if="warehouse['storage-profile']['credentials-group-urn']">
                  <div class="text-overline text-medium-emphasis">Credentials Group</div>
                  <div class="text-body-2 text-mono mt-2">
                    {{ warehouse['storage-profile']['credentials-group-urn'] }}
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Vended Credentials (STS)</div>
                  <div class="mt-2">
                    <v-chip
                      size="small"
                      :variant="warehouse['storage-profile']['sts-enabled'] ? 'flat' : 'outlined'"
                      :color="warehouse['storage-profile']['sts-enabled'] ? 'success' : 'default'">
                      {{ warehouse['storage-profile']['sts-enabled'] ? 'Enabled' : 'Disabled' }}
                    </v-chip>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4">
                  <div class="text-overline text-medium-emphasis">Remote Signing</div>
                  <div class="mt-2">
                    <v-chip
                      size="small"
                      :variant="
                        warehouse['storage-profile']['remote-signing-enabled'] ? 'flat' : 'outlined'
                      "
                      :color="
                        warehouse['storage-profile']['remote-signing-enabled']
                          ? 'success'
                          : 'default'
                      ">
                      {{
                        warehouse['storage-profile']['remote-signing-enabled']
                          ? 'Enabled'
                          : 'Disabled'
                      }}
                    </v-chip>
                  </div>
                </v-col>
                <v-col cols="12" sm="6" md="4" v-if="warehouse['storage-profile']['sts-enabled']">
                  <div class="text-overline text-medium-emphasis">Token Validity</div>
                  <div class="text-body-1 mt-2">
                    {{ warehouse['storage-profile']['sts-token-validity-seconds'] || 3600 }}s
                  </div>
                </v-col>
              </template>
            </v-row>

            <!-- Shown only where it is actionable: a storage the browser reads
                 directly, with vended credentials on. Elsewhere a red chip would
                 be about a bucket that was never in scope. -->
            <template v-if="corsCheckApplicable">
              <v-divider class="my-5"></v-divider>

              <!-- The explanation is long and only wanted once, so it hangs off
                   an info icon rather than sitting above the control forever. -->
              <div class="d-flex align-center mb-3" style="gap: 4px">
                <span class="text-overline text-medium-emphasis">Storage CORS</span>
                <v-tooltip location="bottom" max-width="380">
                  <template #activator="{ props: tipProps }">
                    <v-icon
                      v-bind="tipProps"
                      icon="mdi-information-outline"
                      size="x-small"
                      class="text-medium-emphasis"></v-icon>
                  </template>
                  <span>
                    Whether the bucket's CORS rule allows browsers to read the storage directly,
                    which the data preview and local query engine need. Answered by the catalog
                    against the origin it serves the console from. Checked once per session —
                    refresh to re-test after changing a bucket's CORS rule.
                  </span>
                </v-tooltip>
              </div>
              <div class="d-flex align-center flex-wrap" style="gap: 8px">
                <v-chip
                  size="small"
                  variant="tonal"
                  :color="corsChip.color"
                  :prepend-icon="corsChip.icon">
                  {{ corsChip.text }}
                </v-chip>
                <v-btn
                  icon="mdi-refresh"
                  size="x-small"
                  variant="text"
                  :loading="corsCheckLoading"
                  @click="runCorsCheck"></v-btn>
                <CorsConfigDialog v-if="corsCheckFailed" />
              </div>
              <div v-if="corsCheckDetail" class="text-caption text-medium-emphasis mt-2">
                {{ corsCheckDetail }}
              </div>
            </template>

            <v-divider class="my-5"></v-divider>

            <div class="text-overline text-medium-emphasis mb-1">Layout</div>
            <div class="text-caption text-medium-emphasis mb-3">{{ layoutDescription }}</div>
            <v-row dense>
              <v-col cols="12" md="4">
                <div class="text-overline text-medium-emphasis">Type</div>
                <div class="mt-2">
                  <v-chip size="small" variant="tonal">{{ layoutLabel }}</v-chip>
                </div>
              </v-col>
              <v-col v-if="layout.namespace" cols="12" md="4">
                <div class="text-overline text-medium-emphasis">Namespace Template</div>
                <div class="text-body-2 text-mono mt-2">{{ layout.namespace }}</div>
              </v-col>
              <v-col v-if="layout.tabular" cols="12" md="4">
                <div class="text-overline text-medium-emphasis">Tabular Template</div>
                <div class="text-body-2 text-mono mt-2">{{ layout.tabular }}</div>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<script setup lang="ts">
import { reactive, ref, computed, onMounted, inject, watch } from 'vue';
import { isForbiddenError } from '@/common/errorUtils';
import { tagRefusal } from '@/composables/useTagRights';
import oneLakeIcon from '@/assets/onelake.png';
import stackitLightIcon from '@/assets/stackit-logo.svg';
import stackitDarkIcon from '@/assets/stackit-logo-dark.svg';
import { useUserStore } from '@/stores/user';
import { useVisualStore } from '@/stores/visual';
import EntityTagsChips from './EntityTagsChips.vue';
import CorsConfigDialog from './CorsConfigDialog.vue';
import { storageProbeUrl } from '@/common/storageProbeUrl';
import { useStorageCorsCheck } from '@/composables/useStorageCorsCheck';
import { stsDisabled } from '@/common/vendedCredentials';

const props = defineProps<{
  warehouseId: string;
}>();

// const router = useRouter();
const functions = inject<any>('functions')!;
const visual = inject<any>('visual')!;
const userStore = useUserStore();
const visualStore = useVisualStore();

// --- Storage layout ---------------------------------------------------------
// Absent means `default`: the server treats an omitted layout as the flat one,
// so the card states that rather than rendering a blank.
const layout = computed(
  () =>
    ((warehouse['storage-profile'] as any)?.['storage-layout'] as {
      type?: string;
      namespace?: string;
      tabular?: string;
    }) ?? { type: 'default' },
);

const storageType = computed(() => (warehouse['storage-profile'] as any)?.type as string);

// --- Storage CORS -----------------------------------------------------------
// The catalog's own `cors-origin-allowed` check, pulled out of a storage-access
// validation. Once per warehouse per session — see `useStorageCorsCheck` for why
// this one is not free to re-run.
const {
  result: corsCheck,
  error: corsCheckError,
  ran: corsCheckRan,
  loading: corsCheckLoading,
  run: runStorageCorsCheck,
} = useStorageCorsCheck();

// Gated on the same shape as before: a storage the browser reads directly, with
// vended credentials on. Elsewhere the verdict would be about a bucket that was
// never in scope.
const corsCheckApplicable = computed(() => {
  const profile = warehouse['storage-profile'] as any;
  return !!profile && !stsDisabled(profile) && storageProbeUrl(profile) !== null;
});

const corsCheckFailed = computed(
  () => corsCheck.value?.status === 'failed' || corsCheck.value?.status === 'warning',
);

const corsCheckDetail = computed(() => {
  // Said first: a request that never landed is not this Lakekeeper declining to
  // report a check, and the refresh button beside it is the way to try again.
  if (corsCheckError.value) return `${corsCheckError.value} Refresh to try again.`;
  const check = corsCheck.value;
  if (!check) {
    return corsCheckRan.value ? 'This Lakekeeper does not report a CORS check.' : '';
  }
  if (check.status === 'skipped') return check.reason ? `Skipped: ${check.reason}` : '';
  return check.error?.message ?? '';
});

const corsChip = computed(() => {
  if (corsCheckLoading.value)
    return { color: 'default', icon: 'mdi-timer-sand', text: 'Checking…' };
  if (!corsCheckRan.value)
    return { color: 'default', icon: 'mdi-help-circle-outline', text: 'Not checked' };
  // 'Not reported' would credit the catalog with an answer it never gave.
  if (corsCheckError.value)
    return { color: 'error', icon: 'mdi-alert-circle-outline', text: 'Check failed' };
  const status = corsCheck.value?.status;
  if (status === 'passed') return { color: 'success', icon: 'mdi-check-circle', text: 'Allowed' };
  if (status === 'failed' || status === 'warning')
    return { color: 'warning', icon: 'mdi-alert-circle', text: 'Not allowed' };
  return { color: 'default', icon: 'mdi-minus-circle-outline', text: 'Not reported' };
});

// `force` on every click: the button exists to observe a change made elsewhere,
// so returning the remembered answer would defeat it.
function runCorsCheck() {
  runStorageCorsCheck(warehouse.id, warehouse['storage-profile'] as any, { force: true });
}

// The STACKIT wordmark is ink-on-transparent, so it needs the light/dark pair.
const stackitIcon = computed(() => (visual.themeLight ? stackitLightIcon : stackitDarkIcon));

const LAYOUT_LABELS: Record<string, string> = {
  default: 'Default (flat)',
  'tabular-only': 'Tabular only',
  'full-hierarchy': 'Full hierarchy',
  'parent-namespace-and-tabular': 'Parent namespace and tabular',
};

const LAYOUT_DESCRIPTIONS: Record<string, string> = {
  default: 'No namespace directories — every tabular sits directly under the base location.',
  'tabular-only':
    'No namespace directories; tabulars sit directly under the base location using the template below.',
  'full-hierarchy':
    'One directory per namespace level, one per tabular. Namespaces cannot change parent here: data already written keeps its location, but namespaces created afterwards would be placed outside the moved one.',
  'parent-namespace-and-tabular':
    'One directory for the direct parent namespace, one per tabular. Legacy layout — not settable through the API.',
};

const layoutLabel = computed(
  () => LAYOUT_LABELS[layout.value.type ?? 'default'] ?? layout.value.type,
);
const layoutDescription = computed(() => LAYOUT_DESCRIPTIONS[layout.value.type ?? 'default'] ?? '');

// --- Managed-by (lakekeeper#1828) -------------------------------------------
const isInstanceAdmin = computed(() => userStore.isInstanceAdmin === true);
const managedBy = computed<'self-managed' | 'instance-admin'>(
  () => (warehouse['managed-by'] as any) || 'self-managed',
);
// Spec mutations are locked for non-instance-admins on instance-admin warehouses.
// The managed-by control itself now lives in the Catalog Settings dialog.
const isManagedLocked = computed(
  () => managedBy.value === 'instance-admin' && !isInstanceAdmin.value,
);

function openDeletionSettings() {
  if (!props.warehouseId) return;
  visualStore.requestedWarehouseSettings = {
    warehouseId: props.warehouseId,
    focus: 'soft-deletion',
  };
}

const warehouse = reactive<any>({
  'delete-profile': { type: 'hard' },
  id: '',
  name: '',
  'project-id': '',
  status: 'active',
  'storage-profile': {
    type: 's3',
    bucket: '',
    'key-prefix': '',
    'assume-role-arn': '',
    endpoint: '',
    region: '',
    'path-style-access': null,
    'sts-role-arn': '',
    'sts-enabled': false,
    flavor: undefined,
  },
  protected: false,
});

// Why the configuration is not shown, when it is not.
const readError = ref('');

async function loadWarehouse() {
  readError.value = '';
  try {
    // Silent: the header asks for the same warehouse, and a refusal is said here.
    const whResponse = await functions.getWarehouse(props.warehouseId, false);
    if (whResponse) {
      Object.assign(warehouse, whResponse);
      visual.wahrehouseName = whResponse.name;
      visual.whId = whResponse.id;
      // Not awaited: nothing on this page depends on the verdict, and the
      // validation talks to storage with its own timeout. The session cache
      // means this costs one run per warehouse per session.
      if (corsCheckApplicable.value)
        runStorageCorsCheck(whResponse.id, whResponse['storage-profile'] as any);
    }
  } catch (error) {
    readError.value = isForbiddenError(error)
      ? "You are not allowed to read this warehouse's configuration."
      : tagRefusal(error, "read this warehouse's configuration");
  }
}

// Display-only: server may return null `default-format-version`; resolve to v2 if allowed,
// otherwise highest allowed version (mirrors server semantics).
const allowedFormatVersions = computed<number[]>(
  () => (warehouse['allowed-format-versions'] ?? []) as number[],
);
const resolvedDefaultFormatVersion = computed<number | null>(() => {
  const allowed = allowedFormatVersions.value;
  const serverDefault = (warehouse['default-format-version'] ?? null) as number | null;
  if (serverDefault !== null) return serverDefault;
  if (allowed.length === 0) return null;
  return allowed.includes(2) ? 2 : Math.max(...allowed);
});

onMounted(() => {
  loadWarehouse();
});
// Saved in Settings (the header's menu): this tab holds its own copy.
watch(
  () => visualStore.warehouseChangedSignal.counter,
  () => {
    if (visualStore.warehouseChangedSignal.warehouseId === props.warehouseId) loadWarehouse();
  },
);

function copyToClipboard(text: string) {
  functions.copyToClipboard(text);
}

function formatSeconds(seconds?: number): string {
  if (!seconds) return '-';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);

  return parts.length > 0 ? parts.join(' ') : `${seconds}s`;
}
</script>

<style scoped>
.details-scroll {
  height: 100%;
  overflow-y: auto;
}
</style>

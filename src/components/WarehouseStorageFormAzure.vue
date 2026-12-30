<template>
  <div>
    <!-- 1. Where is the data? -->
    <v-row dense class="mb-3">
      <v-col cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile['account-name']"
          :label="readonly ? 'Account name' : 'Account name *'"
          placeholder="mystorageaccount"
          :readonly="lockLocation"
          :hint="lockLocation ? lockedHint : 'The Azure storage account holding the data'"
          persistent-hint
          :error="!readonly && !profile['account-name']"
          :rules="readonly ? [] : [rules.required]"></v-text-field>
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile.filesystem"
          :label="readonly ? 'Filesystem' : 'Filesystem *'"
          placeholder="my-container"
          :readonly="lockLocation"
          :hint="lockLocation ? lockedHint : 'ADLS Gen2 filesystem — the container in blob storage'"
          persistent-hint
          :error="!readonly && !profile.filesystem"
          :rules="readonly ? [] : [rules.required]"></v-text-field>
      </v-col>
    </v-row>

    <v-row dense class="mb-3">
      <v-col cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile['key-prefix']"
          label="Location"
          placeholder="warehouse"
          :readonly="lockLocation"
          :hint="
            lockLocation
              ? lockedHint
              : 'Folder inside the filesystem — the validation checks call this the location'
          "
          persistent-hint></v-text-field>
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile.host"
          label="Host"
          placeholder="dfs.core.windows.net"
          hint="Optional — only for sovereign clouds or a custom endpoint"
          persistent-hint></v-text-field>
      </v-col>
    </v-row>

    <!-- 2. How does Lakekeeper authenticate? Only the chosen mode's fields. -->
    <div class="text-subtitle-2 mt-6 mb-2">Authentication</div>
    <div v-if="readonly" class="text-body-2 text-medium-emphasis mb-3">
      {{ readonlyCredentialNote }}
    </div>
    <template v-else>
      <div v-if="credentialKept" class="text-body-2 text-medium-emphasis mb-3">
        {{ KEPT_CREDENTIAL_NOTE }}
      </div>
      <v-btn-toggle
        v-if="authModes.length > 1"
        v-model="authMode"
        mandatory
        divided
        variant="outlined"
        density="comfortable"
        class="mb-3">
        <v-btn v-for="mode in authModes" :key="mode.value" :value="mode.value">
          {{ mode.title }}
        </v-btn>
      </v-btn-toggle>

      <template v-if="authMode === 'client-credentials'">
        <v-row dense class="mb-3">
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['client-id']"
              :label="readonly ? 'Client ID' : 'Client ID *'"
              placeholder="12345678-1234-1234-1234-123456789abc"
              hint="Application (client) ID from Entra ID"
              persistent-hint
              :error="!credentialLax && !credential['client-id']"
              :rules="credentialLax ? [] : [rules.required]"></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['client-secret']"
              :label="readonly ? 'Client secret' : 'Client secret *'"
              :type="showSecret ? 'text' : 'password'"
              :append-inner-icon="showSecret ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
              hint="Stored encrypted; never returned by the API"
              persistent-hint
              :error="!credentialLax && !credential['client-secret']"
              :rules="credentialLax ? [] : [rules.required]"
              @click:append-inner="showSecret = !showSecret"></v-text-field>
          </v-col>
        </v-row>
        <v-text-field
          density="compact"
          v-model="credential['tenant-id']"
          :label="readonly ? 'Tenant ID' : 'Tenant ID *'"
          placeholder="87654321-4321-4321-4321-abc987654321"
          hint="Directory (tenant) ID from Entra ID"
          persistent-hint
          :error="!credentialLax && !credential['tenant-id']"
          :rules="credentialLax ? [] : [rules.required]"></v-text-field>
      </template>

      <template v-else-if="authMode === 'shared-access-key'">
        <v-text-field
          density="compact"
          v-model="credential.key"
          :label="readonly ? 'Shared access key' : 'Shared access key *'"
          :type="showSecret ? 'text' : 'password'"
          :append-inner-icon="showSecret ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
          hint="Storage account access key from the Azure portal"
          persistent-hint
          :error="!credentialLax && !credential.key"
          :rules="credentialLax ? [] : [rules.required]"
          @click:append-inner="showSecret = !showSecret"></v-text-field>
      </template>

      <v-alert v-else type="info" variant="tonal" density="compact" class="mb-2">
        Uses the managed identity configured on the Lakekeeper server. No credentials to enter.
      </v-alert>
    </template>

    <!-- 3. What do query engines get? Azure vends SAS tokens rather than STS and
         has no remote-signing option, so this is one boolean — a switch, matching
         the S3 and STACKIT panes. -->
    <div class="text-subtitle-2 mt-6 mb-2">Client access</div>
    <div class="text-caption text-medium-emphasis mb-3">
      How engines like Spark or Trino reach the data.
    </div>
    <v-row dense>
      <v-col cols="12" md="6">
        <v-switch
          v-model="profile['sas-enabled']"
          color="primary"
          density="compact"
          hide-details
          label="Vended credentials (SAS)"></v-switch>
        <div class="text-caption text-medium-emphasis mt-1">
          Clients receive short-lived SAS tokens scoped to the table.
        </div>
      </v-col>
      <v-col cols="12" md="6" v-if="profile['sas-enabled']">
        <v-text-field
          density="compact"
          v-model="profile['sas-token-validity-seconds']"
          label="Token validity (seconds)"
          type="number"
          placeholder="3600"
          hint="Default 3600 (1 hour)"
          persistent-hint></v-text-field>
      </v-col>
    </v-row>

    <v-alert
      v-if="!profile['sas-enabled']"
      type="warning"
      variant="tonal"
      density="compact"
      class="mt-3">
      With vending off, clients have to bring their own credentials — Lakekeeper hands out no SAS
      tokens.
    </v-alert>

    <!-- Everything below has a working default. -->
    <v-expansion-panels variant="accordion" flat class="mt-6">
      <v-expansion-panel>
        <v-expansion-panel-title>
          <v-icon class="mr-2" color="primary">mdi-tune</v-icon>
          Layout &amp; options
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <v-switch
            v-model="profile['allow-alternative-protocols']"
            color="primary"
            density="compact"
            hide-details
            label="Allow abfs:// in addition to abfss://"></v-switch>
          <div class="text-caption text-medium-emphasis mt-1 mb-3">
            Accept the unencrypted scheme as well; normally left off.
          </div>

          <v-select
            density="compact"
            v-model="layoutType"
            :items="layoutOptions"
            item-title="name"
            item-value="code"
            label="Storage layout"
            hide-details></v-select>
          <v-alert
            v-if="layoutType !== 'default'"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-3">
            Always include
            <code>{uuid}</code>
            — paths are assigned once and never rewritten, so a name-only template collides when an
            object is renamed and re-created.
          </v-alert>
          <v-text-field
            density="compact"
            v-if="layoutType === 'full-hierarchy'"
            v-model="layoutNamespace"
            label="Namespace template"
            placeholder="ns-{name}-{uuid}"
            class="mt-3"></v-text-field>
          <v-text-field
            density="compact"
            v-if="layoutType !== 'default'"
            v-model="layoutTabular"
            label="Tabular template"
            placeholder="tabular-{name}-{uuid}"
            class="mt-3"></v-text-field>
          <v-alert
            v-if="layoutType !== 'default'"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-3">
            <strong>Example path</strong>
            (namespace "marketing", tabular "customer"):
            <br />
            <code class="mt-1 d-block">{{ layoutExample }}</code>
          </v-alert>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>

<script setup lang="ts">
import { credentialNote } from '@/common/storageSave';
import {
  anyFilled,
  KEPT_CREDENTIAL_NOTE,
  freshCredentialMode,
  rebaseProfile,
  useStorageChange,
} from '@/composables/useStorageChange';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useVisualStore } from '@/stores/visual';

const props = defineProps<{
  // Seed values, e.g. from an imported config or an existing warehouse.
  initial?: { 'storage-profile'?: any; 'storage-credential'?: any } | null;
  // An existing warehouse cannot move: the backend rejects a profile update that
  // changes the location, so those fields are read-only instead of silently failing.
  lockLocation?: boolean;
  // Shown, not edited: no required marks or errors, and the credential —
  // never returned by the API — is summarised instead of offered as empty fields.
  readonly?: boolean;
}>();

// The parent needs to know whether anything was edited — to gate "Update
// profile", to mark the pane, and (in the create flow) to lock the other
// providers once one has been touched.
const emit = defineEmits<{ (e: 'dirty', value: boolean): void }>();

const visualStore = useVisualStore();

// Hidden only when the server explicitly reports the identity as disabled;
// older builds omit the flag, and absence must not be read as "disabled".
const azureSystemIdentityEnabled = computed(
  () => (visualStore.getServerInfo() as any)?.['azure-system-identities-enabled'] !== false,
);

const rules = { required: (v: any) => !!v || 'Required.' };
const showSecret = ref(false);

const lockedHint = 'Fixed after creation — a profile update must keep the same location';

const profile = reactive<Record<string, any>>({
  type: 'adls',
  'account-name': '',
  filesystem: '',
  'sas-enabled': true,
});
const PROFILE_DEFAULTS = JSON.parse(JSON.stringify(profile));

const credential = reactive<Record<string, any>>({
  type: 'az',
  'credential-type': 'client-credentials',
});

const authModes = computed(() => [
  { value: 'client-credentials', title: 'Client credentials' },
  { value: 'shared-access-key', title: 'Shared access key' },
  ...(azureSystemIdentityEnabled.value
    ? [{ value: 'azure-system-identity', title: 'System identity' }]
    : []),
]);

const authMode = computed({
  get: () => (credential['credential-type'] as string) || authModes.value[0].value,
  set: (value: string) => {
    credential['credential-type'] = value;
  },
});

// A seeded or imported config may name a mode this server cannot serve.
watch(
  authModes,
  (modes) => {
    if (!modes.some((mode) => mode.value === credential['credential-type'])) {
      credential['credential-type'] = modes[0].value;
    }
  },
  { immediate: true },
);

const layoutType = ref<'default' | 'tabular-only' | 'full-hierarchy'>('default');
const layoutTabular = ref('tabular-{name}-{uuid}');
const layoutNamespace = ref('ns-{name}-{uuid}');
const layoutOptions = [
  { name: 'Default — {uuid} segments', code: 'default' },
  { name: 'Tabular only — no namespace directories', code: 'tabular-only' },
  { name: 'Full hierarchy — a directory per namespace level', code: 'full-hierarchy' },
];

const EXAMPLE_UUID = '00000000-0000-0000-0000-000000000000';
const renderTemplate = (tpl: string, name: string) =>
  tpl.replace(/\{name\}/g, name).replace(/\{uuid\}/g, EXAMPLE_UUID);

const layoutExample = computed(() => {
  const tabular = layoutTabular.value || 'tabular-{name}-{uuid}';
  if (layoutType.value === 'tabular-only') return renderTemplate(tabular, 'customer');
  if (layoutType.value === 'full-hierarchy')
    return (
      renderTemplate(layoutNamespace.value || 'ns-{name}-{uuid}', 'marketing') +
      '/' +
      renderTemplate(tabular, 'customer')
    );
  return '';
});

function setLayout(layout?: {
  type?: typeof layoutType.value;
  tabular?: string;
  namespace?: string;
}) {
  layoutType.value = layout?.type ?? 'default';
  layoutTabular.value = layout?.tabular ?? 'tabular-{name}-{uuid}';
  layoutNamespace.value = layout?.namespace ?? 'ns-{name}-{uuid}';
}

function buildLayout() {
  if (layoutType.value === 'tabular-only')
    return { type: 'tabular-only', tabular: layoutTabular.value };
  if (layoutType.value === 'full-hierarchy')
    return {
      type: 'full-hierarchy',
      namespace: layoutNamespace.value,
      tabular: layoutTabular.value,
    };
  return { type: 'default' };
}

onMounted(() => {
  if (props.initial?.['storage-profile']) Object.assign(profile, props.initial['storage-profile']);
  if (props.initial?.['storage-credential'])
    Object.assign(credential, props.initial['storage-credential']);

  const layout = profile['storage-layout'];
  if (layout?.type) {
    layoutType.value = layout.type;
    if (layout.tabular) layoutTabular.value = layout.tabular;
    if (layout.namespace) layoutNamespace.value = layout.namespace;
  }

  baseline = JSON.stringify(getData());
  profileBaseline.value = JSON.stringify(getData()['storage-profile']);
  sealChange();
});

// Dirty is measured against what was seeded, not against "has been typed in", so
// editing a field and undoing it reports clean again.
let baseline = '';
const profileBaseline = ref('');
watch(
  [profile, credential, layoutType, layoutTabular, layoutNamespace],
  () => {
    if (baseline) emit('dirty', JSON.stringify(getData()) !== baseline);
  },
  { deep: true },
);

// v-model on a Vuetify field always yields a string, so numeric fields have to be
// coerced before they go to the API — the backend rejects "3600" for a u64.
function toNumberOrUndefined(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// The credential inputs of each mode; the others are hidden.
const CREDENTIAL_KEYS: Record<string, string[]> = {
  'client-credentials': ['client-id', 'client-secret', 'tenant-id'],
  'shared-access-key': ['key'],
  'azure-system-identity': [],
};

// Drop keys that do not belong to the selected mode.
function getData() {
  const cleanProfile: Record<string, any> = { ...profile };
  cleanProfile['storage-layout'] = buildLayout();
  if (!profile['sas-enabled']) delete cleanProfile['sas-token-validity-seconds'];
  else
    cleanProfile['sas-token-validity-seconds'] = toNumberOrUndefined(
      cleanProfile['sas-token-validity-seconds'],
    );

  const type = credential['credential-type'];
  const cleanCredential: Record<string, any> = { type: 'az', 'credential-type': type };
  for (const k of CREDENTIAL_KEYS[type] ?? []) {
    if (credential[k] !== undefined && credential[k] !== '') cleanCredential[k] = credential[k];
  }
  return { 'storage-profile': cleanProfile, 'storage-credential': cleanCredential };
}

// Every field the template marks with `*`, for the one auth mode actually on
// screen. The dialog gates its Verify tab on this: verifying a configuration
// that is missing half of itself only ever reports what the form already shows.
// What changed against the stored profile, read from the form's own fields.
const {
  seal: sealChange,
  change,
  credentialChanged,
  credentialKept,
  edits: changeEdits,
  rebase: rebaseChange,
  adoptMode,
} = useStorageChange({
  raw: () => ({ ...profile, 'storage-layout': buildLayout() }),
  credential,
  credentialTyped: () => anyFilled(credential, CREDENTIAL_KEYS[authMode.value] ?? []),
  keepsCredential: () => !!props.lockLocation,
});
// No required marks on the credential while the stored one is kept.
const credentialLax = computed(() => !!props.readonly || credentialKept.value);

const isComplete = computed(() => {
  if (!profile['account-name'] || !profile.filesystem) return false;
  if (authMode.value === 'client-credentials')
    return (
      credentialKept.value ||
      (!!credential['client-id'] && !!credential['client-secret'] && !!credential['tenant-id'])
    );
  if (authMode.value === 'shared-access-key') return credentialKept.value || !!credential.key;
  // Managed identity: the server holds the credential, there is nothing to enter.
  return true;
});

// The dialog saves a changed profile through a different endpoint than a changed
// credential, so it asks which half moved.
const profileChanged = computed(
  () =>
    !!profileBaseline.value &&
    JSON.stringify(getData()['storage-profile']) !== profileBaseline.value,
);

const readonlyCredentialNote = computed(() =>
  credentialNote(
    authMode.value,
    authModes.value.find((m) => m.value === authMode.value)?.title ?? authMode.value,
  ),
);

// The warehouse was read again while the reader is editing: show the fresh copy,
// compare against it, and keep what the reader changed and typed.
function rebase(
  fresh: Record<string, any>,
  storedCredential?: { 'credential-type'?: string } | null,
) {
  const adopted = adoptMode(
    freshCredentialMode(
      storedCredential,
      authModes.value.map((m) => m.value),
    ),
  );
  rebaseProfile({
    profile,
    defaults: PROFILE_DEFAULTS,
    fresh,
    edits: changeEdits(),
    restore: { 'storage-layout': setLayout },
    rebase: () => {
      const data = JSON.parse(JSON.stringify(getData()));
      if (!adopted) data['storage-credential'] = JSON.parse(baseline)['storage-credential'];
      baseline = JSON.stringify(data);
      profileBaseline.value = JSON.stringify(data['storage-profile']);
      rebaseChange();
    },
  });
}

defineExpose({
  getData,
  isComplete,
  profileChanged,
  change,
  credentialChanged,
  credentialKept,
  rebase,
});
</script>

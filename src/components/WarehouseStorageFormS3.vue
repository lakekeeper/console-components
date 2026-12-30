<template>
  <div>
    <!-- 1. Where is the data? -->
    <v-row dense class="mb-3">
      <v-col cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile.bucket"
          :hint="lockLocation ? lockedHint : `Bucket holding this warehouse's table data`"
          persistent-hint
          :label="readonly ? 'Bucket' : 'Bucket *'"
          placeholder="my-bucket"
          :readonly="lockLocation"
          :error="!readonly && !profile.bucket"
          :rules="readonly ? [] : [rules.required]"></v-text-field>
      </v-col>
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
              : 'Folder inside the bucket — the validation checks call this the location'
          "
          persistent-hint></v-text-field>
      </v-col>
    </v-row>

    <!-- 2. How do we reach it? Only what this flavour actually needs. -->
    <v-row dense class="mb-3">
      <v-col cols="12" md="6">
        <v-combobox
          density="compact"
          v-model="profile.region"
          hint="Region the bucket lives in"
          persistent-hint
          :items="regions"
          :label="regionRequired && !readonly ? 'Region *' : 'Region'"
          :error="!readonly && regionRequired && !profile.region"
          placeholder="eu-central-1"
          :rules="readonly ? [] : regionRequired ? [rules.required] : []"></v-combobox>
      </v-col>
      <v-col v-if="needsEndpoint" cols="12" md="6">
        <v-text-field
          density="compact"
          v-model="profile.endpoint"
          :label="endpointRequired && !readonly ? 'Endpoint *' : 'Endpoint'"
          :error="!readonly && endpointRequired && !profile.endpoint"
          placeholder="https://minio.internal:9000"
          :hint="
            endpointRequired
              ? 'Required — without it requests resolve to AWS'
              : 'Optional — only when the bucket is not reached at the default endpoint'
          "
          persistent-hint
          :rules="readonly ? [] : endpointRequired ? [rules.required] : []"></v-text-field>
      </v-col>
    </v-row>

    <!-- 3. How does Lakekeeper authenticate? Only the chosen mode's fields. -->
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

      <template v-if="authMode === 'access-key' || authMode === 'aliyun-oss'">
        <v-row dense class="mb-3">
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['access-key-id']"
              hint="Static key Lakekeeper uses to reach the bucket"
              persistent-hint
              :label="readonly ? 'Access Key ID' : 'Access Key ID *'"
              autocomplete="username"
              :error="!credentialLax && !credential['access-key-id']"
              :rules="credentialLax ? [] : [rules.required]"></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['secret-access-key']"
              hint="Stored encrypted; never returned by the API"
              persistent-hint
              :label="readonly ? 'Secret Access Key' : 'Secret Access Key *'"
              autocomplete="current-password"
              :error="!credentialLax && !credential['secret-access-key']"
              :type="showSecret ? 'text' : 'password'"
              :append-inner-icon="showSecret ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
              :rules="credentialLax ? [] : [rules.required]"
              @click:append-inner="showSecret = !showSecret"></v-text-field>
          </v-col>
        </v-row>
      </template>

      <template v-else-if="authMode === 'cloudflare-r2'">
        <v-row dense class="mb-3">
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['access-key-id']"
              :label="readonly ? 'Access Key ID' : 'Access Key ID *'"
              :error="!credentialLax && !credential['access-key-id']"
              :rules="credentialLax ? [] : [rules.required]"></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['secret-access-key']"
              :label="readonly ? 'Secret Access Key' : 'Secret Access Key *'"
              :error="!credentialLax && !credential['secret-access-key']"
              :type="showSecret ? 'text' : 'password'"
              :append-inner-icon="showSecret ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
              :rules="credentialLax ? [] : [rules.required]"
              @click:append-inner="showSecret = !showSecret"></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential.token"
              hint="R2 API token with read/write on the bucket"
              persistent-hint
              :label="readonly ? 'Token' : 'Token *'"
              :error="!credentialLax && !credential.token"
              :type="showSecret ? 'text' : 'password'"
              :rules="credentialLax ? [] : [rules.required]"></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              density="compact"
              v-model="credential['account-id']"
              hint="Cloudflare account that owns the bucket"
              persistent-hint
              :label="readonly ? 'Account ID' : 'Account ID *'"
              :error="!credentialLax && !credential['account-id']"
              :rules="credentialLax ? [] : [rules.required]"></v-text-field>
          </v-col>
        </v-row>
      </template>

      <v-alert
        v-else-if="authMode === NO_CREDENTIAL"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-2">
        Lakekeeper stores no credential for this warehouse — for public buckets, or when access
        comes from the assumed role below.
      </v-alert>

      <v-alert v-else type="info" variant="tonal" density="compact" class="mb-2">
        Uses the IAM role attached to the Lakekeeper server. No credentials to enter.
      </v-alert>
    </template>

    <v-text-field
      density="compact"
      v-if="authMode !== 'cloudflare-r2'"
      v-model="profile['assume-role-arn']"
      label="Assume role ARN"
      placeholder="arn:aws:iam::123456789012:role/my-role"
      hint="Optional — assume this role for storage access"></v-text-field>
    <v-text-field
      density="compact"
      v-if="!readonly && authMode !== 'cloudflare-r2' && authMode !== NO_CREDENTIAL"
      v-model="credential['external-id']"
      label="External ID"
      :type="showSecret ? 'text' : 'password'"
      hint="Optional — required by some role trust policies"></v-text-field>

    <!-- 4. What do query engines get? Two independent paths, not one choice:
         Lakekeeper can vend credentials AND sign requests, and a client picks
         whichever it supports. Modelling this as an exclusive radio (as #275 did)
         makes a valid warehouse unreachable from the form.
         Layout follows the STACKIT pane: one row per path, each path's fields
         beside its own switch, so nothing reads as belonging to the other toggle.
         Session tags are the exception — a repeating key/value list needs the full
         width, so it stays under the STS half it plainly belongs to. -->
    <div class="text-subtitle-2 mt-6 mb-2">Client access</div>
    <div class="text-caption text-medium-emphasis mb-3">
      How engines like Spark or Trino reach the data. Both may be enabled.
    </div>
    <v-row dense>
      <v-col cols="12" md="6">
        <v-switch
          v-model="profile['sts-enabled']"
          color="primary"
          density="compact"
          hide-details
          label="Vended credentials (STS)"></v-switch>
        <div class="text-caption text-medium-emphasis mt-1">
          Clients receive short-lived credentials scoped to the table.
        </div>
      </v-col>
      <v-col cols="12" md="6" v-if="profile['sts-enabled']">
        <v-text-field
          density="compact"
          v-model="profile['sts-role-arn']"
          hint="Role assumed when issuing vended credentials"
          persistent-hint
          :label="stsArnRequired && !readonly ? 'STS role ARN *' : 'STS role ARN'"
          :error="!readonly && stsArnRequired && !profile['sts-role-arn']"
          placeholder="arn:aws:iam::123456789012:role/vending"
          :rules="readonly ? [] : stsArnRequired ? [rules.required] : []"></v-text-field>
        <v-text-field
          density="compact"
          class="mt-3"
          v-model="profile['sts-endpoint']"
          label="STS endpoint"
          hint="Defaults to the S3 endpoint"></v-text-field>
        <v-text-field
          density="compact"
          class="mt-3"
          v-model="profile['sts-token-validity-seconds']"
          hint="Default 3600 (1 hour)"
          persistent-hint
          label="Token validity (seconds)"
          type="number"
          placeholder="3600"></v-text-field>
        <v-text-field
          density="compact"
          class="mt-3"
          v-model="profile['aws-kms-key-arn']"
          label="KMS key ARN"
          hint="Optional — encrypt written objects with this key"></v-text-field>
      </v-col>
    </v-row>

    <div v-if="profile['sts-enabled'] && !(readonly && !sessionTags.length)" class="mt-2">
      <div class="text-caption text-medium-emphasis mt-3 mb-1">
        Session tags — passed when assuming the STS role
      </div>
      <v-row v-for="(tag, i) in sessionTags" :key="i" dense align="center">
        <v-col cols="5">
          <v-text-field v-model="tag.key" label="Key" density="compact" hide-details />
        </v-col>
        <v-col cols="5">
          <v-text-field v-model="tag.value" label="Value" density="compact" hide-details />
        </v-col>
        <v-col cols="2">
          <v-btn
            v-if="!readonly"
            icon="mdi-delete-outline"
            variant="text"
            size="small"
            color="error"
            @click="sessionTags.splice(i, 1)"></v-btn>
        </v-col>
      </v-row>
      <v-btn
        v-if="!readonly"
        prepend-icon="mdi-plus"
        variant="text"
        size="small"
        class="mt-1"
        @click="sessionTags.push({ key: '', value: '' })">
        Session tag
      </v-btn>
    </div>

    <v-row dense class="mt-2">
      <v-col cols="12" md="6">
        <v-switch
          v-model="profile['remote-signing-enabled']"
          color="primary"
          density="compact"
          hide-details
          label="Remote signing"></v-switch>
        <div class="text-caption text-medium-emphasis mt-1">
          Lakekeeper signs each request; nothing is handed to the client.
        </div>
      </v-col>
      <v-col cols="12" md="6" v-if="profile['remote-signing-enabled']">
        <v-select
          density="compact"
          v-model="profile['remote-signing-url-style']"
          :items="urlStyles"
          item-title="name"
          item-value="code"
          label="Remote signing URL style"
          clearable
          placeholder="Auto-detect"></v-select>
      </v-col>
    </v-row>

    <v-alert
      v-if="!profile['sts-enabled'] && !profile['remote-signing-enabled']"
      type="warning"
      variant="tonal"
      density="compact"
      class="mt-3">
      With both off, clients have to bring their own credentials — Lakekeeper hands out neither
      signatures nor tokens.
    </v-alert>

    <!-- Everything below has a working default; unlike `endpoint`, none of it is
         required to get connected. -->
    <v-expansion-panels variant="accordion" flat class="mt-6">
      <v-expansion-panel>
        <v-expansion-panel-title>
          <v-icon class="mr-2" color="primary">mdi-tune</v-icon>
          Layout &amp; options
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <v-row dense class="mb-3">
            <v-col cols="12" md="6">
              <v-switch
                v-model="profile['path-style-access']"
                color="primary"
                density="compact"
                hide-details
                label="Path style access"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Use bucket-in-path URLs instead of virtual-host style. Needed by most S3-compatible
                storage.
              </div>
            </v-col>
            <v-col cols="12" md="6">
              <v-switch
                v-model="profile['push-s3-delete-disabled']"
                color="primary"
                density="compact"
                hide-details
                label="Disable push S3 delete"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Stop Lakekeeper issuing S3 deletes; leave clean-up to a bucket lifecycle rule.
              </div>
            </v-col>
            <v-col cols="12" md="6">
              <v-switch
                v-model="profile['allow-alternative-protocols']"
                color="primary"
                density="compact"
                hide-details
                label="Allow s3a / s3n protocols"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Accept s3a:// and s3n:// locations in addition to s3://.
              </div>
            </v-col>
            <v-col cols="12" md="6">
              <v-switch
                v-model="profile['legacy-md5-behavior']"
                color="primary"
                density="compact"
                hide-details
                label="Legacy MD5 checksums"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Send legacy MD5 checksums, for older S3-compatible systems that require them.
              </div>
            </v-col>
            <v-col v-if="objectTaggingApplies" cols="12" md="6">
              <v-switch
                v-model="profile['allow-object-tagging']"
                color="primary"
                density="compact"
                hide-details
                label="Allow object tagging"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Let clients that can write to a table also read and set the tags of its objects.
                Iceberg's
                <code>s3.write.tags.*</code>
                and
                <code>s3.delete.tags.*</code>
                properties need this. The access key and roles that Lakekeeper uses for this bucket
                must also allow reading and setting object tags.
              </div>
            </v-col>
            <v-col v-if="profile['sts-enabled']" cols="12" md="6">
              <v-switch
                v-model="profile['sts-session-policy-principal']"
                color="primary"
                density="compact"
                hide-details
                label="Principal in STS session policy"></v-switch>
              <div class="text-caption text-medium-emphasis mt-1">
                Add
                <code>"Principal": "*"</code>
                to every statement of the session policy. Some S3-compatible STS implementations
                reject a session policy without one; AWS and MinIO reject one that has it. Leave off
                unless vending fails without it.
              </div>
            </v-col>
          </v-row>

          <v-select
            density="compact"
            v-model="layoutType"
            :items="layoutOptions"
            item-title="name"
            item-value="code"
            label="Storage layout"
            class="mt-4"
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
            v-if="layoutType !== 'default' && !layoutTabular.includes('{uuid}')"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2">
            Tabular template has no
            <code>{uuid}</code>
            — paths collide if a tabular is renamed and re-created.
          </v-alert>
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
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useVisualStore } from '@/stores/visual';
import { credentialNote, CREDENTIAL_MISSING, NO_CREDENTIAL } from '@/common/storageSave';
import { S3_REGIONS } from '@/common/storageRegions';
import {
  anyFilled,
  KEPT_CREDENTIAL_NOTE,
  freshCredentialMode,
  rebaseProfile,
  useStorageChange,
} from '@/composables/useStorageChange';

export type S3Flavor = 'aws' | 'cloudflare-r2' | 'aliyun-oss' | 's3-compat';

const props = defineProps<{
  flavor: S3Flavor;
  // Seed values, e.g. from an imported config or an existing warehouse.
  initial?: { 'storage-profile'?: any; 'storage-credential'?: any } | null;
  // An existing warehouse cannot move: the backend rejects a profile update that
  // changes the location, so those fields are read-only instead of silently failing.
  // It also keeps its stored credential until the connection or credential changes.
  lockLocation?: boolean;
  // Shown, not edited: no required marks or errors, and the credential —
  // never returned by the API — is summarised instead of offered as empty fields.
  readonly?: boolean;
}>();

// The parent needs to know whether anything was edited — to gate "Update
// profile", to mark the pane, and (in the create flow) to lock the other
// providers once one has been touched.
const emit = defineEmits<{ (e: 'dirty', value: boolean): void }>();

const DEFAULT_CREDENTIAL_TYPE: Record<S3Flavor, string> = {
  aws: 'access-key',
  'cloudflare-r2': 'cloudflare-r2',
  'aliyun-oss': 'aliyun-oss',
  's3-compat': 'access-key',
};

// The component owns its state; the parent reads it back via getData(). Mutating
// props directly would both trip vue/no-mutating-props and alias the parent's
// object, which is how the old forms ended up impossible to reset.
const profile = reactive<Record<string, any>>({
  type: 's3',
  bucket: '',
  region: props.flavor === 's3-compat' ? 'local' : '',
  flavor: props.flavor === 'aws' ? 'aws' : 's3-compat',
  'remote-signing-enabled': true,
  'sts-enabled': props.flavor === 'cloudflare-r2' || props.flavor === 'aliyun-oss',
});
const PROFILE_DEFAULTS = JSON.parse(JSON.stringify(profile));

const credential = reactive<Record<string, any>>({
  type: 's3',
  'credential-type': DEFAULT_CREDENTIAL_TYPE[props.flavor],
});

onMounted(() => {
  if (props.initial?.['storage-profile']) Object.assign(profile, props.initial['storage-profile']);
  const seededCredential = props.initial?.['storage-credential'];
  if (seededCredential) Object.assign(credential, seededCredential);
  // An explicit null is a config without a credential, as Download writes "No
  // credential"; a config that leaves the field out keeps the default mode.
  else if (seededCredential === null && authModes.value.some((m) => m.value === NO_CREDENTIAL))
    credential['credential-type'] = NO_CREDENTIAL;

  const layout = profile['storage-layout'];
  if (layout?.type) {
    layoutType.value = layout.type;
    if (layout.tabular) layoutTabular.value = layout.tabular;
    if (layout.namespace) layoutNamespace.value = layout.namespace;
  }
  const tags = profile['sts-session-tags'];
  if (tags)
    sessionTags.push(
      ...Object.entries(tags).map(([key, value]) => ({ key, value: String(value) })),
    );

  baseline = dirtySnapshot();
  profileBaseline.value = JSON.stringify(JSON.parse(baseline)['storage-profile']);
  sealChange();
});

// Dirty is measured against what was seeded, not against "has been typed in", so
// editing a field and undoing it reports clean again. The watcher itself is
// registered at the bottom of this file, once everything it reads exists.
let baseline = '';
const profileBaseline = ref('');

// The server reads these flags as false when they are unset. An existing warehouse
// returns them as `null`, a new profile leaves them out, and a switch turned off
// writes `false`, so the dirty check treats all three as the same value.
const FALSE_WHEN_UNSET = [
  'path-style-access',
  'allow-alternative-protocols',
  'legacy-md5-behavior',
  'allow-object-tagging',
  'sts-session-policy-principal',
];

function dirtySnapshot() {
  const data = getData();
  for (const key of FALSE_WHEN_UNSET)
    if (!data['storage-profile'][key]) delete data['storage-profile'][key];
  return JSON.stringify(data);
}

const sessionTags = reactive<{ key: string; value: string }[]>([]);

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

// Shows what the templates actually resolve to — the placeholders are otherwise
// hard to reason about.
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

function setSessionTags(tags?: Record<string, unknown>) {
  sessionTags.splice(
    0,
    sessionTags.length,
    ...Object.entries(tags ?? {}).map(([key, value]) => ({ key, value: String(value) })),
  );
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

// Drop keys that do not belong to the selected mode, so the payload matches what
// the user actually chose rather than everything the form ever touched.
// v-model on a Vuetify field always yields a string, so numeric fields have to be
// coerced before they go to the API — the backend rejects "3600" for a u64.
function toNumberOrUndefined(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// The credential inputs of each mode; the others are hidden. No credential has none.
const CREDENTIAL_KEYS: Record<string, string[]> = {
  'access-key': ['access-key-id', 'secret-access-key', 'external-id'],
  'aliyun-oss': ['access-key-id', 'secret-access-key', 'external-id'],
  'aws-system-identity': ['external-id'],
  'cloudflare-r2': ['access-key-id', 'secret-access-key', 'token', 'account-id'],
};

function getData() {
  const cleanProfile: Record<string, any> = { ...profile };
  if (!profile['sts-enabled']) {
    for (const k of [
      'sts-role-arn',
      'sts-endpoint',
      'sts-token-validity-seconds',
      'sts-session-tags',
      'sts-session-policy-principal',
      'aws-kms-key-arn',
    ])
      delete cleanProfile[k];
  }
  if (!profile['remote-signing-enabled']) delete cleanProfile['remote-signing-url-style'];

  cleanProfile['storage-layout'] = buildLayout();
  if (profile['sts-enabled']) {
    cleanProfile['sts-token-validity-seconds'] = toNumberOrUndefined(
      cleanProfile['sts-token-validity-seconds'],
    );
    const tags = sessionTags.filter((t) => t.key.trim() && t.value.trim());
    cleanProfile['sts-session-tags'] = tags.length
      ? Object.fromEntries(tags.map((t) => [t.key.trim(), t.value.trim()]))
      : undefined;
  }

  const type = credential['credential-type'];
  // Sent as null: the warehouse then carries no credential at all.
  if (type === NO_CREDENTIAL)
    return { 'storage-profile': cleanProfile, 'storage-credential': null };
  const cleanCredential: Record<string, any> = { type: 's3', 'credential-type': type };
  for (const k of CREDENTIAL_KEYS[type] ?? []) {
    if (credential[k] !== undefined && credential[k] !== '') cleanCredential[k] = credential[k];
  }
  return { 'storage-profile': cleanProfile, 'storage-credential': cleanCredential };
}

// Every field the template marks with `*`, for the one auth mode actually on
// screen. The dialog gates its Verify tab on this: verifying a configuration
// that is missing half of itself only ever reports what the form already shows.
// `missingInput` names the first one still empty, so a blocked save can say
// what to fill in; empty when nothing is missing.
// Nothing is missing while the stored credential is kept.
function credentialMissing() {
  return credentialKept.value ? '' : CREDENTIAL_MISSING;
}
const missingInput = computed(() => {
  if (!profile.bucket) return 'the bucket';
  if (regionRequired.value && !profile.region) return 'the region';
  if (needsEndpoint.value && endpointRequired.value && !profile.endpoint) return 'the endpoint';
  if (profile['sts-enabled'] && stsArnRequired.value && !profile['sts-role-arn'])
    return 'the STS role ARN';
  if (authMode.value === 'cloudflare-r2')
    return credential['access-key-id'] &&
      credential['secret-access-key'] &&
      credential.token &&
      credential['account-id']
      ? ''
      : credentialMissing();
  if (authMode.value === 'access-key' || authMode.value === 'aliyun-oss')
    return credential['access-key-id'] && credential['secret-access-key']
      ? ''
      : credentialMissing();
  // System identity or No credential: there is nothing to enter.
  return '';
});
const isComplete = computed(() => !missingInput.value);

// What changed against the stored profile, read from the form's own fields: the
// payload drops the STS fields while STS is off.
function sessionTagMap() {
  const tags = sessionTags.filter((t) => t.key.trim() && t.value.trim());
  return Object.fromEntries(tags.map((t) => [t.key.trim(), t.value.trim()]));
}
const {
  seal: sealChange,
  change,
  credentialChanged,
  credentialKept,
  edits: changeEdits,
  rebase: rebaseChange,
  adoptMode,
} = useStorageChange({
  raw: () => ({ ...profile, 'storage-layout': buildLayout(), 'sts-session-tags': sessionTagMap() }),
  credential,
  credentialTyped: () => anyFilled(credential, CREDENTIAL_KEYS[authMode.value] ?? []),
  keepsCredential: () => !!props.lockLocation,
});
// No required marks on the credential while the stored one is kept.
const credentialLax = computed(() => !!props.readonly || credentialKept.value);

// The dialog saves a changed profile through a different endpoint than a changed
// credential, so it asks which half moved. Compared the same way as `dirty`.
const profileChanged = computed(() => {
  if (!profileBaseline.value) return false;
  return JSON.stringify(JSON.parse(dirtySnapshot())['storage-profile']) !== profileBaseline.value;
});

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
  // The rows as typed: the API map drops a row without a key or value, and a
  // half-filled row is still the reader's.
  const rows = sessionTags.map((t) => ({ ...t }));
  const edits = changeEdits();
  rebaseProfile({
    profile,
    defaults: PROFILE_DEFAULTS,
    fresh,
    edits,
    restore: { 'storage-layout': setLayout, 'sts-session-tags': setSessionTags },
    rebase: () => {
      const data = JSON.parse(dirtySnapshot());
      if (!adopted) data['storage-credential'] = JSON.parse(baseline)['storage-credential'];
      baseline = JSON.stringify(data);
      profileBaseline.value = JSON.stringify(data['storage-profile']);
      rebaseChange();
    },
  });
  if ('sts-session-tags' in edits) sessionTags.splice(0, sessionTags.length, ...rows);
  else sessionTags.push(...rows.filter((t) => !(t.key.trim() && t.value.trim())));
}

defineExpose({
  getData,
  isComplete,
  missingInput,
  profileChanged,
  change,
  credentialChanged,
  credentialKept,
  rebase,
});

const visual = useVisualStore();
const showSecret = ref(false);

const rules = {
  required: (v: any) => !!v || 'Required.',
};

const lockedHint = 'Fixed after creation — a profile update must keep the same location';

// --- 2. Reachability ---------------------------------------------------------
// s3-compat has no AWS default to fall back on: without an endpoint the client
// silently resolves to AWS, so it is required rather than "advanced".
const endpointRequired = computed(() => props.flavor === 's3-compat');
const needsEndpoint = computed(() => props.flavor !== 'cloudflare-r2');
const regionRequired = computed(() => props.flavor !== 's3-compat');

// --- 3. Authentication -------------------------------------------------------
// Hidden only when the server explicitly reports the identity as disabled.
// Older Lakekeeper builds omit the flag entirely, and absence must not be read
// as "disabled" — that would silently drop a working option.
const awsSystemIdentityEnabled = computed(
  () => (visual.getServerInfo() as any)?.['aws-system-identities-enabled'] !== false,
);

const authModes = computed(() => {
  if (props.flavor === 'cloudflare-r2') return [{ value: 'cloudflare-r2', title: 'R2 token' }];
  if (props.flavor === 'aliyun-oss') return [{ value: 'aliyun-oss', title: 'Access key' }];
  if (props.flavor === 's3-compat')
    return [
      { value: 'access-key', title: 'Access key' },
      { value: NO_CREDENTIAL, title: 'No credential' },
    ];
  return [
    { value: 'access-key', title: 'Access key' },
    ...(awsSystemIdentityEnabled.value
      ? [{ value: 'aws-system-identity', title: 'System identity' }]
      : []),
    { value: NO_CREDENTIAL, title: 'No credential' },
  ];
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

const authMode = computed({
  get: () => (credential['credential-type'] as string) || authModes.value[0].value,
  set: (value: string) => {
    credential['credential-type'] = value;
  },
});

// --- 4. Client access --------------------------------------------------------
// Two independent booleans on the wire, bound directly: a warehouse may vend
// credentials and sign requests at the same time.

// s3-compat storage (MinIO etc.) can vend without a role; everything else needs one.
const stsArnRequired = computed(() => props.flavor !== 's3-compat' && !profile['assume-role-arn']);

// Cloudflare R2 has no object tags.
const objectTaggingApplies = computed(() => props.flavor !== 'cloudflare-r2');

// Disabling a path deliberately leaves its fields alone: `getData` drops them
// from the payload anyway, and clearing them here loses a typed role ARN the
// moment someone toggles STS off and on again while comparing the two paths.

const urlStyles = [
  { name: 'Path', code: 'path' },
  { name: 'Virtual host', code: 'virtual_host' },
  { name: 'Auto', code: 'auto' },
];

watch(
  [profile, credential, sessionTags, layoutType, layoutTabular, layoutNamespace],
  () => {
    if (baseline) emit('dirty', dirtySnapshot() !== baseline);
  },
  { deep: true },
);

const regions = S3_REGIONS;
</script>

<template>
  <v-card variant="flat" class="mb-4">
    <v-card-item class="pb-1">
      <template #prepend>
        <v-icon color="primary">mdi-tune-vertical</v-icon>
      </template>
      <v-card-title class="text-subtitle-1 font-weight-medium">Storage settings</v-card-title>
      <v-card-subtitle>
        {{
          editable
            ? 'Change these without the credential. Each save tests storage access first.'
            : 'How Lakekeeper and clients use the storage'
        }}
      </v-card-subtitle>
    </v-card-item>

    <v-card-text>
      <!-- A save that changed more than one setting, a failed access test, and
           a conflict are about the whole card, not one row. -->
      <v-alert
        v-if="cardError"
        type="error"
        variant="tonal"
        density="compact"
        class="mb-4"
        closable
        @click:close="cardError = ''">
        {{ cardError }}
      </v-alert>
      <v-alert
        v-if="conflict"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-4"
        closable
        @click:close="conflict = false">
        The warehouse changed while saving. It was reloaded and your edits are kept: save them
        again.
      </v-alert>

      <div v-for="field in fields" :key="field.key" class="wss-row" :data-key="field.key">
        <div class="d-flex align-start ga-2">
          <div class="flex-grow-1" style="min-width: 0">
            <!-- Booleans -->
            <template v-if="field.kind === 'boolean'">
              <v-switch
                :model-value="effective(field) === true"
                :disabled="!editable || saving || (field.key === 'sts-enabled' && !!stsFixed)"
                color="primary"
                density="compact"
                hide-details
                :label="field.label"
                @update:model-value="edit(field, $event === true)"></v-switch>
            </template>

            <!-- Seconds -->
            <template v-else-if="field.kind === 'seconds'">
              <v-text-field
                :model-value="secondsText(field)"
                :readonly="!editable"
                :disabled="saving"
                :variant="editable ? 'outlined' : 'plain'"
                type="number"
                min="0"
                density="compact"
                :label="field.label"
                :placeholder="`${field.defaultValue} (default)`"
                persistent-placeholder
                :error-messages="problem(field)"
                hide-details="auto"
                style="max-width: 320px"
                @update:model-value="editSeconds(field, $event)"></v-text-field>
            </template>

            <!-- Storage layout -->
            <template v-else-if="field.kind === 'layout'">
              <v-select
                :model-value="layoutType"
                :items="LAYOUT_OPTIONS"
                item-title="name"
                item-value="code"
                :readonly="!editable"
                :disabled="saving"
                :variant="editable ? 'outlined' : 'plain'"
                :menu-icon="editable ? undefined : ''"
                density="compact"
                :label="field.label"
                hide-details
                style="max-width: 460px"
                @update:model-value="editLayoutType($event)"></v-select>
              <div v-if="layoutType !== 'default'" class="d-flex flex-wrap ga-3 mt-3">
                <v-text-field
                  v-if="layoutType === 'full-hierarchy'"
                  :model-value="layoutValue?.namespace ?? ''"
                  :readonly="!editable"
                  :disabled="saving"
                  :variant="editable ? 'outlined' : 'plain'"
                  density="compact"
                  label="Namespace template"
                  placeholder="ns-{name}-{uuid}"
                  hide-details
                  style="min-width: 220px; max-width: 320px"
                  @update:model-value="editLayoutTemplate('namespace', $event)"></v-text-field>
                <v-text-field
                  :model-value="layoutValue?.tabular ?? ''"
                  :readonly="!editable"
                  :disabled="saving"
                  :variant="editable ? 'outlined' : 'plain'"
                  density="compact"
                  label="Tabular template"
                  placeholder="tabular-{name}-{uuid}"
                  hide-details
                  style="min-width: 220px; max-width: 320px"
                  @update:model-value="editLayoutTemplate('tabular', $event)"></v-text-field>
              </div>
              <div v-if="problem(field)" class="text-caption text-error mt-1">
                {{ problem(field) }}
              </div>
            </template>

            <div class="text-caption text-medium-emphasis wss-hint">
              {{ field.key === 'sts-enabled' && stsFixed ? stsFixed : field.hint }}
              <template v-if="isDefault(field) && field.kind !== 'layout'">
                Not set: the default ({{ defaultText(field) }}) applies.
              </template>
            </div>
            <div v-if="fieldErrors[field.key]" class="text-caption text-error mt-1">
              {{ fieldErrors[field.key] }}
            </div>
          </div>

          <!-- Per-row save and undo: a quick fix of one value should not need a
               trip to the footer. -->
          <div v-if="editable" class="d-flex align-center ga-1 flex-shrink-0 wss-actions">
            <v-btn
              v-if="field.nullable && !isDefault(field) && !changed(field)"
              size="x-small"
              variant="text"
              :disabled="saving"
              @click="edit(field, null)">
              Reset to default
            </v-btn>
            <template v-if="changed(field)">
              <v-tooltip text="Save this setting" location="top">
                <template #activator="{ props: tip }">
                  <v-btn
                    v-bind="tip"
                    icon="mdi-check"
                    size="small"
                    variant="text"
                    color="primary"
                    :aria-label="`Save ${field.label}`"
                    :disabled="saving || !!problem(field)"
                    :loading="saving && savingKeys.includes(field.key)"
                    @click="save([field.key])"></v-btn>
                </template>
              </v-tooltip>
              <v-tooltip text="Undo" location="top">
                <template #activator="{ props: tip }">
                  <v-btn
                    v-bind="tip"
                    icon="mdi-undo"
                    size="small"
                    variant="text"
                    :aria-label="`Undo ${field.label}`"
                    :disabled="saving"
                    @click="undo(field.key)"></v-btn>
                </template>
              </v-tooltip>
            </template>
          </div>
        </div>
      </div>

      <div v-if="editable" class="d-flex align-center ga-3 mt-4">
        <span v-if="saving" class="text-caption text-medium-emphasis">
          <v-progress-circular indeterminate size="14" width="2" class="mr-1"></v-progress-circular>
          Testing storage access and saving…
        </span>
        <v-spacer></v-spacer>
        <v-btn
          v-if="changedKeys.length > 1"
          size="small"
          variant="text"
          :disabled="saving"
          @click="reset">
          Undo all
        </v-btn>
        <v-btn
          size="small"
          color="primary"
          :variant="canSaveAll ? 'flat' : 'outlined'"
          prepend-icon="mdi-content-save-outline"
          :disabled="!canSaveAll"
          :loading="saving && savingKeys.length > 1"
          @click="save(changedKeys)">
          {{
            changedKeys.length === 0
              ? 'Save'
              : `Save ${changedKeys.length} change${changedKeys.length === 1 ? '' : 's'}`
          }}
        </v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type {
  GetWarehouseResponse,
  StorageLayout,
  StorageProfile,
} from '@/gen/management/types.gen';
import { useFunctions } from '@/plugins/functions';
import { useVisualStore } from '@/stores/visual';
import { Type } from '@/common/enums';
import { getErrorCode } from '@/common/errorUtils';
import { tagRefusal } from '@/composables/useTagRights';
import {
  effectiveSetting,
  sameSetting,
  settingFields,
  settingProblem,
  settingsPatch,
  storedSetting,
  stsFixedOn,
  type SettingField,
  type SettingValue,
  type SettingsStorageType,
} from '@/common/storageSettings';

const props = defineProps<{
  warehouse: GetWarehouseResponse;
  editable: boolean;
}>();

const emit = defineEmits<{
  // A save landed: the parent re-reads the warehouse.
  (e: 'saved', warehouse: GetWarehouseResponse): void;
  // The warehouse changed under the save: the parent re-reads it, the edits stay.
  (e: 'stale'): void;
  (e: 'dirty', count: number): void;
}>();

const functions = useFunctions();
const visual = useVisualStore();

// The server's answer to the last save, until the parent's re-read arrives: the
// saved values must not flash back to the old ones in between.
const savedProfile = ref<StorageProfile | null>(null);
watch(
  () => props.warehouse['storage-profile'],
  () => (savedProfile.value = null),
  { deep: true },
);
const profile = computed(() => savedProfile.value ?? props.warehouse['storage-profile']);
const fields = computed(() => settingFields(profile.value));
const stsFixed = computed(() => stsFixedOn(props.warehouse['storage-credential-type']));

// Only what the reader touched. Everything else shows what is stored, so a
// re-read after a conflict updates the untouched rows and keeps the edits.
const edits = reactive<Record<string, SettingValue>>({});
const fieldErrors = reactive<Record<string, string>>({});
const cardError = ref('');
const conflict = ref(false);
const saving = ref(false);
const savingKeys = ref<string[]>([]);

function stored(key: string): SettingValue {
  return storedSetting(profile.value, key);
}
function current(field: SettingField): SettingValue {
  return field.key in edits ? edits[field.key] : stored(field.key);
}
function effective(field: SettingField): SettingValue {
  return effectiveSetting(field, current(field));
}
function isDefault(field: SettingField): boolean {
  return sameSetting(current(field), null);
}
function defaultText(field: SettingField): string {
  if (field.kind === 'boolean') return field.defaultValue ? 'on' : 'off';
  return String(field.defaultValue);
}
function changed(field: SettingField): boolean {
  return field.key in edits && !sameSetting(edits[field.key], stored(field.key));
}
function problem(field: SettingField): string {
  return changed(field) ? settingProblem(field, current(field)) : '';
}

const changedKeys = computed(() => fields.value.filter(changed).map((f) => f.key));
const canSaveAll = computed(
  () =>
    !saving.value &&
    changedKeys.value.length > 0 &&
    fields.value.every((f) => !changed(f) || !settingProblem(f, current(f))),
);
watch(
  () => changedKeys.value.length,
  (n) => emit('dirty', n),
);

function edit(field: SettingField, value: SettingValue) {
  delete fieldErrors[field.key];
  if (sameSetting(value, stored(field.key))) delete edits[field.key];
  else edits[field.key] = value;
}
function editSeconds(field: SettingField, text: string) {
  const trimmed = String(text ?? '').trim();
  // An emptied field on a setting that takes null resets it to the default.
  if (trimmed === '') return edit(field, field.nullable ? null : NaN);
  edit(field, Number(trimmed));
}
function secondsText(field: SettingField): string {
  const value = current(field);
  return typeof value === 'number' && !Number.isNaN(value) ? String(value) : '';
}
function undo(key: string) {
  delete edits[key];
  delete fieldErrors[key];
}
function reset() {
  for (const key of Object.keys(edits)) delete edits[key];
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[key];
  cardError.value = '';
  conflict.value = false;
}

// --- Storage layout -----------------------------------------------------------
const LAYOUT_OPTIONS = [
  { name: 'Default — {uuid} segments', code: 'default' },
  { name: 'Tabular only — no namespace directories', code: 'tabular-only' },
  { name: 'Full hierarchy — a directory per namespace level', code: 'full-hierarchy' },
];
const layoutField = computed(() => fields.value.find((f) => f.kind === 'layout'));
const layoutValue = computed(
  () =>
    (layoutField.value ? current(layoutField.value) : null) as
      (StorageLayout & { namespace?: string; tabular?: string }) | null,
);
const layoutType = computed(() => layoutValue.value?.type ?? 'default');

function editLayoutType(type: string) {
  const field = layoutField.value;
  if (!field) return;
  if (type === 'default') return edit(field, null);
  const tabular = layoutValue.value?.tabular || 'tabular-{name}-{uuid}';
  edit(
    field,
    type === 'full-hierarchy'
      ? {
          type: 'full-hierarchy',
          namespace: layoutValue.value?.namespace || 'ns-{name}-{uuid}',
          tabular,
        }
      : { type: 'tabular-only', tabular },
  );
}
function editLayoutTemplate(part: 'namespace' | 'tabular', text: string) {
  const field = layoutField.value;
  if (!field || !layoutValue.value) return;
  edit(field, { ...layoutValue.value, [part]: text } as StorageLayout);
}

// --- Save -----------------------------------------------------------------------
function isNetworkError(error: unknown): boolean {
  const message = (error as { message?: string })?.message ?? String(error ?? '');
  return error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(message);
}

async function save(keys: string[]) {
  const warehouseId = props.warehouse['warehouse-id'] || props.warehouse.id;
  if (!keys.length || saving.value || !warehouseId) return;
  const body = settingsPatch(
    profile.value.type as SettingsStorageType,
    Object.fromEntries(keys.map((k) => [k, edits[k]])),
  );
  saving.value = true;
  savingKeys.value = keys;
  cardError.value = '';
  conflict.value = false;
  for (const key of keys) delete fieldErrors[key];
  try {
    const updated = await functions.updateStorageSettings(warehouseId, body, false);
    savedProfile.value = updated?.['storage-profile'] ?? null;
    for (const key of keys) delete edits[key];
    visual.setSnackbarMsg({
      function: 'updateStorageSettings',
      text: keys.length === 1 ? 'Storage setting saved' : `${keys.length} storage settings saved`,
      ttl: 3000,
      ts: Date.now(),
      type: Type.SUCCESS,
    });
    emit('saved', updated);
  } catch (error) {
    if (getErrorCode(error) === 409) {
      conflict.value = true;
      emit('stale');
      return;
    }
    // A failed access test is about the storage, not the setting that was sent,
    // so it goes on the card with every check that failed.
    const model = (error as { error?: { message?: string; stack?: string[] } })?.error;
    if (model?.message?.startsWith('Storage validation failed')) {
      const others = (model.stack ?? []).filter((line) => line.startsWith('Also failed'));
      cardError.value = [model.message, ...others].join(' ');
      return;
    }
    // No answer at all: the server is unreachable, or it predates this request
    // (its 404 fails the CORS preflight, so the browser reports only a network
    // error). Neither is about the setting, so it goes on the card.
    if (isNetworkError(error)) {
      cardError.value =
        'Could not reach the server to change the storage settings. Servers older than Lakekeeper 0.16 do not offer changing settings without the credential: use "Change connection…" there.';
      return;
    }
    const message = tagRefusal(error, 'change the storage settings');
    // One setting: its row. Several: the card.
    if (keys.length === 1) fieldErrors[keys[0]] = message;
    else cardError.value = message;
  } finally {
    saving.value = false;
    savingKeys.value = [];
  }
}

defineExpose({ reset });
</script>

<style scoped>
.wss-row {
  padding: 10px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.08);
}
.wss-row:last-of-type {
  border-bottom: none;
}
.wss-hint {
  margin-top: 2px;
  max-width: 640px;
}
.wss-actions {
  min-height: 40px;
}
</style>

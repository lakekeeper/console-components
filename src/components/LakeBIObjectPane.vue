<template>
  <div class="lbo">
    <div class="lbo__bar">
      <v-chip v-if="content" size="small" variant="tonal" prepend-icon="mdi-history">
        version {{ content.pointer.version }}
      </v-chip>
      <v-chip
        v-if="content && validated"
        size="small"
        variant="tonal"
        class="ml-2"
        :color="errors.length ? 'error' : warnings.length ? 'warning' : 'success'"
        :prepend-icon="errors.length ? 'mdi-alert-circle-outline' : 'mdi-check-circle-outline'"
        data-test="lakebi-validity">
        {{ validityText }}
      </v-chip>
      <v-spacer />
      <v-btn
        v-if="openUrl && format !== 'lakebi-geo'"
        size="small"
        variant="tonal"
        prepend-icon="mdi-open-in-app"
        :to="openUrl"
        data-test="open-in-lakebi">
        Open in LakeBI
      </v-btn>
      <v-btn size="small" variant="text" icon="mdi-refresh" :loading="loading" @click="load" />
    </div>

    <div v-if="loading && !content" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" />
    </div>
    <v-alert
      v-else-if="refusal"
      :type="refusal.kind === 'empty' ? 'info' : 'warning'"
      variant="tonal"
      class="ma-4"
      data-test="lakebi-refusal">
      {{ refusal.message }}
    </v-alert>
    <template v-else-if="content">
      <v-alert
        v-if="validationError"
        type="warning"
        variant="tonal"
        density="compact"
        class="mx-4 mb-2">
        Validation is unavailable: {{ validationError }}
      </v-alert>
      <div v-if="summary" class="lbo__summary text-body-2 text-medium-emphasis">{{ summary }}</div>
      <v-list
        v-if="diagnostics.length"
        density="compact"
        class="lbo__diags"
        data-test="lakebi-diagnostics">
        <v-list-item
          v-for="(d, i) in diagnostics"
          :key="i"
          :prepend-icon="d.severity === 'error' ? 'mdi-alert-circle-outline' : 'mdi-alert-outline'"
          :base-color="d.severity === 'error' ? 'error' : 'warning'"
          @click="d.line && jump(d.line)">
          <v-list-item-title class="text-wrap">{{ d.message }}</v-list-item-title>
          <v-list-item-subtitle>
            <span v-if="d.line">line {{ d.line }}{{ d.col ? `:${d.col}` : '' }} ·</span>
            {{ d.path || '/' }} ·
            <code>{{ d.code }}</code>
          </v-list-item-subtitle>
        </v-list-item>
      </v-list>
      <div ref="source" class="lbo__source">
        <div
          v-for="(line, i) in lines"
          :key="i"
          :data-line="i + 1"
          class="lbo__line"
          :class="{ 'lbo__line--bad': badLines.has(i + 1), 'lbo__line--hit': hit === i + 1 }">
          <span class="lbo__no">{{ i + 1 }}</span>
          <span class="lbo__txt">{{ line || ' ' }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  LakeBIReadError,
  useLakeBIObject,
  type LakeBIContent,
  type LakeBIReadRefusal,
} from '@/composables/useLakeBIObject';

interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  path: string;
  line?: number;
  col?: number;
}

const props = defineProps<{
  warehouseId: string;
  namespaceId: string;
  tableName: string;
  /** Generic-table format: `ossie`, `lakebi-report` or `lakebi-geo`. */
  format: string;
  /** Where "Open in LakeBI" leads; the button is hidden without it. */
  openUrl?: string;
}>();

const { readCurrent } = useLakeBIObject();
const loading = ref(false);
const content = ref<LakeBIContent | null>(null);
const refusal = ref<LakeBIReadRefusal | null>(null);
const diagnostics = ref<Diagnostic[]>([]);
const validated = ref(false);
const validationError = ref('');
const summary = ref('');
const source = ref<HTMLElement>();
const hit = ref<number | null>(null);

const lines = computed(() => (content.value?.text ?? '').split('\n'));
const errors = computed(() => diagnostics.value.filter((d) => d.severity === 'error'));
const warnings = computed(() => diagnostics.value.filter((d) => d.severity === 'warning'));
const badLines = computed(
  () => new Set(errors.value.map((d) => d.line).filter(Boolean) as number[]),
);
const validityText = computed(() => {
  if (errors.value.length)
    return `${errors.value.length} error${errors.value.length === 1 ? '' : 's'}`;
  if (warnings.value.length)
    return `valid · ${warnings.value.length} warning${warnings.value.length === 1 ? '' : 's'}`;
  return 'valid';
});

/** Validate with @lakebi/core, loaded on demand so the wasm only ships when used. */
async function validate(c: LakeBIContent) {
  validated.value = false;
  validationError.value = '';
  diagnostics.value = [];
  summary.value = '';
  try {
    const core = await import('@lakebi/core');
    if (props.format === 'ossie') {
      const v = await core.validateOssie(c.text);
      diagnostics.value = v.diagnostics;
      if (v.model) {
        const m = v.model as {
          datasets?: unknown[];
          metrics?: unknown[];
          relationships?: unknown[];
        };
        const nMetrics =
          (m.metrics?.length ?? 0) +
          (m.datasets ?? []).reduce<number>(
            (a, d) => a + ((d as { metrics?: unknown[] }).metrics?.length ?? 0),
            0,
          );
        summary.value = `${m.datasets?.length ?? 0} datasets · ${m.relationships?.length ?? 0} relationships · ${nMetrics} metrics`;
      }
    } else if (props.format === 'lakebi-report') {
      const v = await core.validateReport(c.text);
      diagnostics.value = v.diagnostics;
      const r = v.report as
        { pages?: Array<{ visuals?: unknown[] }>; sources?: unknown[] } | undefined;
      if (r) {
        const visuals = (r.pages ?? []).reduce((a, p) => a + (p.visuals?.length ?? 0), 0);
        summary.value = `${r.pages?.length ?? 0} pages · ${visuals} visuals · ${r.sources?.length ?? 0} sources`;
      }
    } else {
      try {
        const g = JSON.parse(c.text) as { features?: unknown[] };
        summary.value = `${g.features?.length ?? 0} features`;
      } catch (e) {
        validationError.value = `not valid GeoJSON: ${(e as Error).message}`;
      }
    }
    validated.value = props.format !== 'lakebi-geo';
  } catch (e) {
    validationError.value = String((e as Error)?.message ?? e);
  }
}

async function load() {
  loading.value = true;
  refusal.value = null;
  try {
    const c = await readCurrent(props.warehouseId, props.namespaceId, props.tableName);
    content.value = c;
    await validate(c);
  } catch (e) {
    content.value = null;
    refusal.value =
      e instanceof LakeBIReadError
        ? e.refusal
        : { kind: 'failed', message: String((e as Error)?.message ?? e) };
  } finally {
    loading.value = false;
  }
}

function jump(line: number) {
  hit.value = line;
  source.value?.querySelector(`[data-line="${line}"]`)?.scrollIntoView({ block: 'center' });
}

onMounted(load);
watch(() => [props.warehouseId, props.namespaceId, props.tableName], load);
</script>

<style scoped>
.lbo {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.lbo__bar {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  flex: none;
}
.lbo__summary {
  padding: 0 16px 8px;
  flex: none;
}
.lbo__diags {
  flex: none;
  max-height: 30%;
  overflow-y: auto;
}
.lbo__source {
  flex: 1;
  min-height: 0;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.5;
  padding: 0 0 16px;
}
.lbo__line {
  display: flex;
  white-space: pre;
}
.lbo__line--bad {
  background: rgba(var(--v-theme-error), 0.1);
}
.lbo__line--hit {
  outline: 1px solid rgb(var(--v-theme-primary));
}
.lbo__no {
  flex: none;
  width: 48px;
  padding-right: 12px;
  text-align: right;
  color: rgba(var(--v-theme-on-surface), 0.4);
  user-select: none;
}
</style>

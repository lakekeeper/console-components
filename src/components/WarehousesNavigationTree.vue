<template>
  <v-sheet class="d-flex flex-column" color="transparent" style="height: 100%; overflow: hidden">
    <!-- What to browse, its refresh, then the warehouse-wide search under it.
         The search is the backend's fuzzy search over one whole warehouse, so it
         is there as soon as a warehouse is, and is the only search on the page
         (DESIGN.md: narrowing is picking — it lives in the picker column). `/`
         or the magnifier beside a folded tree's toggle brings it back. -->
    <v-sheet color="transparent" class="px-3 pt-2 pb-2 flex-shrink-0">
      <div class="d-flex align-center">
        <WarehousePicker
          v-if="!props.warehouseId"
          v-model="selectedSearchWarehouse"
          :warehouses="warehouseChoices"
          :loading="isLoading"
          all-label="All warehouses"
          clearable
          class="flex-grow-1 tree-picker"
          style="min-width: 0" />
        <div
          v-else
          class="flex-grow-1 d-flex align-center px-1 text-truncate"
          style="min-width: 0; min-height: 28px; font-size: 0.875rem">
          <v-icon size="x-small" class="mr-1">mdi-warehouse</v-icon>
          <span class="text-truncate">{{ props.warehouseName || selectedSearchWarehouse }}</span>
        </div>
        <v-btn
          icon="mdi-refresh"
          size="x-small"
          variant="text"
          :loading="isLoading"
          title="Refresh warehouses"
          @click="refreshWarehouses"></v-btn>
      </div>

      <v-text-field
        v-if="searchWarehouseId"
        ref="searchFieldRef"
        v-model="searchQuery"
        density="compact"
        variant="outlined"
        placeholder="Search the whole warehouse…"
        aria-label="Search the whole warehouse"
        prepend-inner-icon="mdi-magnify"
        hide-details
        clearable
        persistent-clear
        class="tree-search mt-2"
        :loading="isSearching"
        @keydown.down.prevent="moveActive(1)"
        @keydown.up.prevent="moveActive(-1)"
        @keydown.enter.prevent="onSearchEnter"
        @keydown.esc.prevent="onSearchEsc"
        @click:clear="clearSearch">
        <template v-if="!searchQuery" #append-inner>
          <kbd class="tree-search__key" title="Press / to search">/</kbd>
        </template>
      </v-text-field>
      <div v-else class="tree-search__hint mt-2">
        <v-icon size="x-small">mdi-magnify</v-icon>
        Pick a warehouse to search all of its tables and views
      </div>
    </v-sheet>
    <v-divider class="border-opacity-25"></v-divider>

    <!-- While there is a query the results take the tree's place and the rest of
         the column, with one scroll; the tree is only hidden, so its expansion
         survives and comes back unchanged when the query is cleared. -->
    <div v-if="searchMode" class="tree-search__results" role="listbox">
      <div v-if="searchError" class="tree-search__note">
        <v-icon v-if="searchForbidden" size="x-small" color="warning">mdi-lock-outline</v-icon>
        <v-icon v-else size="x-small" color="error">mdi-alert-circle-outline</v-icon>
        {{ searchError }}
      </div>
      <template v-else>
        <div class="tree-search__summary">
          <template v-if="!hasSearched || (searchBusy && !searchResults.length)">
            Searching…
          </template>
          <template v-else>
            {{ searchResults.length }} match{{ searchResults.length === 1 ? '' : 'es' }} in
            {{ searchWarehouseName }} · Esc to clear
          </template>
        </div>
        <div v-if="hasSearched && !searchBusy && !searchResults.length" class="tree-search__note">
          No tables or views match “{{ searchText }}”
        </div>
        <template v-for="(result, i) in orderedResults" :key="`${result.type}-${result.id}`">
          <div v-if="i === 0 && similarStart > 0" class="tree-search__group">Matches</div>
          <div v-if="i === similarStart && similarStart > 0" class="tree-search__group">
            Similar
          </div>
          <div
            :ref="(el) => setResultRef(el, i)"
            class="tree-search__row"
            :class="{
              'tree-search__row--active': i === activeIndex,
              'tree-search__row--stale': searchBusy,
            }"
            role="option"
            :aria-selected="i === activeIndex"
            @mouseenter="activeIndex = i"
            @mousedown.prevent
            @click="openSearchResult(result)">
            <img
              v-if="result.type === 'table'"
              :src="icebergIcon"
              width="15"
              height="15"
              alt=""
              class="tree-search__icon" />
            <v-icon v-else-if="result.type === 'view'" size="x-small" class="tree-search__icon">
              mdi-eye-outline
            </v-icon>
            <v-icon v-else size="x-small" class="tree-search__icon text-medium-emphasis">
              mdi-alpha-g
            </v-icon>
            <span class="tree-search__text">
              <span class="tree-search__name">
                <template v-for="(part, j) in highlight(result.name)" :key="j">
                  <strong v-if="part.match">{{ part.text }}</strong>
                  <template v-else>{{ part.text }}</template>
                </template>
              </span>
              <span class="tree-search__ns">{{ result.namespace }}</span>
            </span>
            <!-- The server's ranking, as the tree always showed it: 1 − distance. -->
            <span
              v-if="matchPercent(result) !== null"
              class="tree-search__score"
              title="Fuzzy match score">
              {{ matchPercent(result) }}%
            </span>
          </div>
        </template>
      </template>
    </div>

    <PinnedObjects
      v-if="!searchMode"
      v-model:collapsed="pinsCollapsed"
      :pins="visiblePins"
      :icon-for="pinIcon"
      :warehouse-name-for="pinWarehouseName"
      @open="openPin"
      @unpin="unpin" />

    <!-- Tree View (hidden, not unmounted, while search results stand in for it) -->
    <v-sheet
      v-show="!searchMode"
      color="transparent"
      class="flex-grow-1 tree-scroller"
      style="overflow-y: auto; overflow-x: auto; min-height: 0">
      <v-treeview
        v-model:opened="openedItems"
        :items="visibleTreeItems"
        item-value="id"
        density="compact"
        open-on-click
        indent-lines="default"
        expand-icon="mdi-chevron-right"
        collapse-icon="mdi-chevron-down"
        no-data-text="No warehouses available"
        class="tree-view pa-2"
        style="background-color: transparent !important; --v-treeview-indent-line-opacity: 0.2">
        <template v-slot:prepend="{ item }">
          <!-- Warehouse: cloud provider icon, chosen like SQL's (common/storageIcon). -->
          <template v-if="item.type === 'warehouse'">
            <v-icon v-if="warehouseIcon(item).src" size="small">
              <v-img
                :src="warehouseIcon(item).src"
                width="18"
                :height="warehouseIcon(item).height ?? 18" />
            </v-icon>
            <v-icon v-else size="small" :color="warehouseIcon(item).color">
              {{ warehouseIcon(item).icon }}
            </v-icon>
          </template>
          <v-icon
            v-else-if="item.type === 'status' && item.statusKind === 'error'"
            size="x-small"
            color="error">
            mdi-alert-circle-outline
          </v-icon>
          <v-icon
            v-else-if="item.type === 'status' && item.statusKind === 'forbidden'"
            size="x-small"
            color="warning">
            mdi-lock-outline
          </v-icon>
          <v-icon size="x-small" v-else-if="item.type === 'namespace'">mdi-folder-outline</v-icon>
          <v-icon
            v-else-if="item.type === 'generic-table' && item.format === 'dataset'"
            size="x-small"
            color="amber-darken-2">
            mdi-file-multiple-outline
          </v-icon>
          <!-- A plain `img`, not `v-img`: that component brings an
               intersection observer, a loading state machine and a
               placeholder transition, per row, for a 15px format badge that is
               already in the bundle. -->
          <img
            v-else-if="
              (item.type === 'table' || item.type === 'generic-table') && formatIcon(item.format)
            "
            :src="formatIcon(item.format)!"
            width="15"
            height="15"
            alt="" />
          <v-icon
            v-else-if="item.type === 'table' || item.type === 'generic-table'"
            size="x-small"
            class="text-medium-emphasis">
            mdi-alpha-g
          </v-icon>
          <v-icon size="x-small" v-else-if="item.type === 'view'">mdi-eye-outline</v-icon>
          <v-icon size="small" v-else-if="item.type === 'load-more'" class="text-medium-emphasis">
            mdi-dots-horizontal
          </v-icon>
        </template>
        <template v-slot:title="{ item }">
          <div
            class="tree-item-container"
            :class="{
              'tree-leaf-row':
                item.type === 'table' ||
                item.type === 'view' ||
                item.type === 'generic-table' ||
                item.type === 'status',
            }"
            :style="
              isActiveItem(item)
                ? 'background: rgba(var(--v-theme-primary), 0.14); border-radius: 4px; padding-left: 4px;'
                : ''
            ">
            <span
              v-if="item.type === 'status'"
              class="tree-item-title tree-item-status"
              :class="{ 'text-error': item.statusKind === 'error' }">
              {{ item.name }}
              <a
                v-if="item.statusKind !== 'empty'"
                class="tree-item-retry"
                href="#"
                @click.prevent.stop="retryLoad(item)">
                Retry
              </a>
            </span>
            <span
              v-else
              class="tree-item-title"
              :class="{ 'tree-item-title--warehouse': item.type === 'warehouse' }"
              @click="onTitleClick(item)"
              :style="{
                cursor:
                  item.type === 'load-more' ||
                  (!props.pickable &&
                    (item.type === 'warehouse' ||
                      item.type === 'namespace' ||
                      item.type === 'table' ||
                      item.type === 'view' ||
                      item.type === 'generic-table'))
                    ? 'pointer'
                    : 'default',
                fontStyle: item.type === 'load-more' ? 'italic' : 'normal',
                // Bold marks the open object only; at 13–14px, bolding every
                // container row made the whole tree read heavy.
                fontWeight: isActiveItem(item) ? 600 : 400,
                color: isActiveItem(item)
                  ? 'rgb(var(--v-theme-primary))'
                  : item.type === 'load-more'
                    ? 'rgba(var(--v-theme-on-surface), 0.6)'
                    : undefined,
              }">
              {{ item.name }}
            </span>
            <!-- Sticky to the pane's right edge: the tree scrolls sideways for long
                 names, and the actions would otherwise sit past the widest row. -->
            <span class="tree-item-actions">
              <v-btn
                v-if="!props.pickable && isPinnable(item)"
                :icon="isPinned(item) ? 'mdi-pin-off-outline' : 'mdi-pin-outline'"
                size="x-small"
                variant="text"
                class="tree-item-action-btn"
                :title="isPinned(item) ? 'Unpin' : 'Pin'"
                @click.stop="togglePin(item)"></v-btn>
              <v-btn
                v-if="props.pickable && canPick(item.type)"
                icon="mdi-plus-circle-outline"
                size="x-small"
                variant="text"
                color="primary"
                class="tree-item-action-btn"
                :title="`Pick ${item.name}`"
                @click.stop="handlePick(item)"></v-btn>
              <v-menu v-if="!props.pickable && item.type === 'namespace'">
                <template v-slot:activator="{ props }">
                  <v-btn
                    icon="mdi-open-in-new"
                    size="x-small"
                    variant="text"
                    v-bind="props"
                    class="tree-item-action-btn"
                    @click.stop
                    title="Go to namespace tab"></v-btn>
                </template>
                <v-list density="compact" class="compact-menu">
                  <v-list-item @click="navigateToTab(item, 'namespaces')" density="compact">
                    <v-list-item-title class="text-caption">
                      <v-icon size="x-small" class="mr-1">mdi-folder-multiple</v-icon>
                      Namespaces
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item @click="navigateToTab(item, 'tables')" density="compact">
                    <v-list-item-title class="text-caption">
                      <v-icon size="x-small" class="mr-1">mdi-table</v-icon>
                      Tables
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item @click="navigateToTab(item, 'views')" density="compact">
                    <v-list-item-title class="text-caption">
                      <v-icon size="x-small" class="mr-1">mdi-eye-outline</v-icon>
                      Views
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item @click="navigateToTab(item, 'datasets')" density="compact">
                    <v-list-item-title class="text-caption">
                      <v-icon size="x-small" class="mr-1" color="amber-darken-2">
                        mdi-file-multiple-outline
                      </v-icon>
                      Datasets
                    </v-list-item-title>
                  </v-list-item>
                </v-list>
              </v-menu>
            </span>
          </div>
        </template>
      </v-treeview>
    </v-sheet>
  </v-sheet>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, computed, onBeforeUnmount, nextTick } from 'vue';
import { compareByName, compareTreeItems } from '@/common/resourceOrdering';
import { useRoute } from 'vue-router';
import { useFunctions } from '@/plugins/functions';
import { useVisualStore } from '@/stores/visual';
import { Type } from '@/common/enums';
import { logError, isForbiddenError, isNotFoundError } from '@/common/errorUtils';
import { useWarehouseSearch, type WarehouseSearchHit } from '@/composables/useWarehouseSearch';
import icebergIcon from '@/assets/iceberg.svg';
import { warehouseIconSpec, type IconSpec } from '@/common/storageIcon';
import { usePinnedObjects, type PinnedObject } from '@/composables/usePinnedObjects';
import PinnedObjects from './PinnedObjects.vue';
import deltaIcon from '@/assets/delta.svg';
import vortexLightIcon from '@/assets/vortex_logo.svg';
import vortexDarkIcon from '@/assets/vortex_logo_dark_theme.svg';
import lanceIcon from '@/assets/lance.png';
import paimonIcon from '@/assets/paimon.svg';
import zarrIcon from '@/assets/zarr.png';
import icechunkIcon from '@/assets/icechunk.png';
import WarehousePicker from './WarehousePicker.vue';

const props = defineProps<{
  warehouseId?: string; // Optional: filter to show only this warehouse
  warehouseName?: string; // Optional: warehouse name for header
  activeNamespacePath?: string; // Dot-separated namespace path to auto-expand to
  // When true, row click no longer navigates; a `+` button per row emits `pick` instead.
  // Use this when the tree is used as a resource picker (e.g. Cedar Resolve).
  pickable?: boolean;
  // Restrict which node types show the pick button (e.g. ['table']). When omitted,
  // all supported types are pickable.
  pickableTypes?: Array<'warehouse' | 'namespace' | 'table' | 'view' | 'generic-table'>;
}>();

// Whether a node type can be picked, honouring the optional pickableTypes restriction.
function canPick(type: string): boolean {
  const supported = ['warehouse', 'namespace', 'table', 'view', 'generic-table'];
  if (!supported.includes(type)) return false;
  return !props.pickableTypes || props.pickableTypes.includes(type as any);
}

const functions = useFunctions();
const visualStore = useVisualStore();

const emit = defineEmits<{
  (
    e: 'navigate',
    item: {
      type: string;
      warehouseId: string;
      namespaceId?: string;
      name: string;
      id?: string;
      tab?: string;
    },
  ): void;
  (
    e: 'pick',
    item: {
      type: string;
      warehouseId: string;
      namespaceId?: string;
      name: string;
      id?: string;
    },
  ): void;
}>();

function handlePick(item: TreeItem) {
  emit('pick', {
    type: item.type,
    warehouseId: item.warehouseId,
    namespaceId: item.namespaceId,
    name: item.name,
    id: item.id,
  });
}

// In pickable mode, suppress row-click navigation entirely (treeview chevron still
// handles expansion); only the `+` button picks. Load-more remains active.
function onTitleClick(item: TreeItem) {
  if (item.type === 'load-more') {
    handleLoadMore(item);
    return;
  }
  if (props.pickable) return;
  handleNavigate(item);
}

interface TreeItem {
  id: string;
  name: string;
  type: 'warehouse' | 'namespace' | 'table' | 'view' | 'generic-table' | 'load-more' | 'status';
  children?: TreeItem[];
  warehouseId: string;
  namespaceId?: string; // Full namespace path with dots (e.g., 'finance.sub')
  loaded?: boolean;
  /** Storage profile type — only set on warehouse nodes. */
  storageType?: 's3' | 'adls' | 'gcs' | 'onelake' | 'stackit';
  storageFlavor?: string;
  storageEndpoint?: string;
  /** Tabular format — 'iceberg' on table nodes, gt.format on generic-table nodes. */
  format?: string;
  /** For load-more nodes: which resource types to load more of */
  loadMoreTypes?: ('namespace' | 'table' | 'view' | 'generic-table')[];
  /**
   * Status rows stand in for children that could not be shown: a failed or
   * forbidden load, or an empty container. `retryOf` is the node to reload.
   */
  statusKind?: 'error' | 'forbidden' | 'empty';
  retryOf?: string;
}

/** Max items per API page for tree loads — keeps DOM light. */
const TREE_PAGE_SIZE = 100;

/** Root-level "Load more" node: the warehouse list endpoint returns everything. */
const WAREHOUSE_LOAD_MORE_ID = 'load-more-warehouses';

// Per-format brand icon. Anything outside this map renders as `mdi-alpha-g` (generic).
// Vortex ships dark/light variants — pick by the current theme.
function formatIcon(format?: string): string | null {
  switch ((format ?? '').toLowerCase()) {
    case 'iceberg':
      return icebergIcon;
    case 'delta':
      return deltaIcon;
    case 'lance':
      return lanceIcon;
    case 'paimon':
      return paimonIcon;
    case 'zarr':
      return zarrIcon;
    case 'icechunk':
      return icechunkIcon;
    case 'vortex':
      return visualStore.themeLight ? vortexLightIcon : vortexDarkIcon;
    default:
      return null;
  }
}

const treeItems = ref<TreeItem[]>([]);
const openedItems = ref<string[]>([]);
const isLoading = ref(false);
// `hoveredItem` used to live here: set on every row's mouseenter and cleared
// on mouseleave, and read by nothing. Dead state is not free when it is
// reactive — moving the pointer down a hundred-row tree re-rendered every row
// twice per row it passed. The hover affordance it was presumably meant for is
// CSS, which costs nothing per row and never re-enters Vue.

// Highlight the tree node matching the current route so the open object stays
// visually selected. Namespace ids in the tree are dotted; route nsid uses \x1F.
const route = useRoute();
const activeMatch = computed(() => {
  const p = route.path || '';
  const prm = route.params as Record<string, string>;
  const wh = prm.id;
  if (!wh) return null;
  const nsDotted = (prm.nsid || '').split('\x1F').join('.');
  if (prm.tid && p.includes('/generic-table/'))
    return { type: 'generic-table', warehouseId: wh, namespaceId: nsDotted, name: prm.tid };
  if (prm.tid) return { type: 'table', warehouseId: wh, namespaceId: nsDotted, name: prm.tid };
  if (prm.vid) return { type: 'view', warehouseId: wh, namespaceId: nsDotted, name: prm.vid };
  if (prm.nsid) return { type: 'namespace', warehouseId: wh, namespaceId: nsDotted, name: '' };
  return { type: 'warehouse', warehouseId: wh, namespaceId: '', name: '' };
});
function isActiveItem(item: {
  type: string;
  warehouseId: string;
  namespaceId?: string;
  name: string;
}): boolean {
  const a = activeMatch.value;
  if (!a || item.warehouseId !== a.warehouseId) return false;
  if (a.type === 'warehouse') return item.type === 'warehouse';
  if (a.type === 'namespace')
    return item.type === 'namespace' && item.namespaceId === a.namespaceId;
  return item.type === a.type && item.namespaceId === a.namespaceId && item.name === a.name;
}

// Pagination tokens keyed by parent node id → { namespaces, tables, views, genericTables }
const pageTokens = ref<
  Record<string, { namespaces?: string; tables?: string; views?: string; genericTables?: string }>
>({});
const selectedSearchWarehouse = ref<string | null>(props.warehouseId || null);

// Get projectId from visual store
const projectId = computed(() => visualStore.projectSelected['project-id']);

// Storage key for tree state (different for all warehouses vs single warehouse filter)
const storageKey = computed(() => {
  if (props.warehouseId) {
    return `${projectId.value}-${props.warehouseId}`;
  }
  return projectId.value;
});

// Effective warehouse ID for search: prop takes priority, otherwise user-selected
const searchWarehouseId = computed(() => props.warehouseId || selectedSearchWarehouse.value);

// Warehouse options for the picker (only needed when no warehouseId prop)
// Includes the warehouses still behind "Load more": the selector picks what to
// search, and a warehouse that exists but has not been paged into the tree yet
// is still a valid thing to search.
const warehouseChoices = computed(() =>
  [...treeItems.value, ...pendingWarehouses.value]
    .filter((item) => item.type === 'warehouse')
    .map((item) => ({ id: item.warehouseId, name: item.name })),
);

/**
 * What the tree shows: every warehouse, or the picked one alone.
 *
 * A pick past the first page is paged in first (the watcher below), because
 * every lookup that makes a node work — the `openedItems` watcher that loads
 * children, expandTreeToPath — searches `treeItems` alone. Showing it straight
 * out of `pendingWarehouses` drew the row, but expanding it loaded nothing.
 * Nodes pass through by reference, never cloned: expanding one mutates
 * `item.children` in place.
 *
 * Skipped entirely when the component is already scoped to a warehouse by prop;
 * there is nothing to narrow.
 */
const visibleTreeItems = computed(() => {
  const id = props.warehouseId ? null : selectedSearchWarehouse.value;
  if (!id) return treeItems.value;
  const picked = treeItems.value.find(
    (item) => item.type === 'warehouse' && item.warehouseId === id,
  );
  return picked ? [picked] : [];
});

watch(selectedSearchWarehouse, (id) => {
  if (id && !props.warehouseId) ensureWarehouseRendered(id);
});

// Backend fuzzy search over the whole warehouse (useWarehouseSearch).
const {
  query: searchQuery,
  results: searchResults,
  searching: isSearching,
  searched: hasSearched,
  error: searchError,
  forbidden: searchForbidden,
  search: performSearch,
  dismiss: dismissSearch,
  clear: clearSearch,
} = useWarehouseSearch(searchWarehouseId);

const SEARCH_MIN_CHARS = 2;
const SEARCH_DEBOUNCE_MS = 300;
const searchFieldRef = ref<{ focus: () => void; blur: () => void } | null>(null);
const activeIndex = ref(-1);
const resultEls: HTMLElement[] = [];
let searchTimer: ReturnType<typeof setTimeout> | undefined;
// True while a debounced search is waiting to run: the results on screen belong
// to the previous text, so they are dimmed and "no matches" is not claimed yet.
const searchPending = ref(false);
const searchBusy = computed(() => isSearching.value || searchPending.value);

const searchText = computed(() => searchQuery.value?.trim() ?? '');
// From two characters on, the results stand in for the tree; under that there
// is nothing to rank on and the tree stays.
const searchMode = computed(
  () => !!searchWarehouseId.value && searchText.value.length >= SEARCH_MIN_CHARS,
);

const searchWarehouseName = computed(
  () =>
    props.warehouseName ||
    warehouseNodes.value.get(searchWarehouseId.value ?? '')?.name ||
    'this warehouse',
);

/** The server's score as the tree always showed it: 1 − distance, in percent. */
function matchPercent(hit: WarehouseSearchHit): number | null {
  if (hit.distance === null || hit.distance === undefined) return null;
  return Math.max(0, Math.min(100, Math.round((1 - hit.distance) * 100)));
}

function byScore(a: WarehouseSearchHit, b: WarehouseSearchHit): number {
  return (a.distance ?? Infinity) - (b.distance ?? Infinity);
}

/**
 * Hits whose name or dotted namespace contains the text come first; the
 * fuzzy-only ones ("Similar") after them. Each group best score first.
 */
const searchGroups = computed(() => {
  const q = searchText.value.toLowerCase();
  const exact: WarehouseSearchHit[] = [];
  const similar: WarehouseSearchHit[] = [];
  for (const hit of searchResults.value) {
    const literal =
      !!q && (hit.name.toLowerCase().includes(q) || hit.namespace.toLowerCase().includes(q));
    (literal ? exact : similar).push(hit);
  }
  return { exact: exact.sort(byScore), similar: similar.sort(byScore) };
});

const orderedResults = computed(() => [...searchGroups.value.exact, ...searchGroups.value.similar]);

/** Index of the first "Similar" row; 0 means no exact hits, so no subheaders. */
const similarStart = computed(() => searchGroups.value.exact.length);

function cancelPendingSearch() {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = undefined;
  searchPending.value = false;
}

function runSearchNow() {
  cancelPendingSearch();
  if (searchText.value.length < SEARCH_MIN_CHARS) return;
  performSearch();
}

watch(searchQuery, () => {
  cancelPendingSearch();
  if (searchText.value.length < SEARCH_MIN_CHARS) {
    dismissSearch();
    return;
  }
  searchTimer = setTimeout(runSearchNow, SEARCH_DEBOUNCE_MS);
  searchPending.value = true;
});

// A fresh answer highlights its best hit, so Enter opens it.
watch(orderedResults, (list) => {
  resultEls.length = 0;
  activeIndex.value = list.length ? 0 : -1;
});

function setResultRef(el: unknown, i: number) {
  if (el instanceof HTMLElement) resultEls[i] = el;
}

function moveActive(step: number) {
  const n = orderedResults.value.length;
  if (!searchMode.value || !n) return;
  activeIndex.value = (activeIndex.value + step + n) % n;
  resultEls[activeIndex.value]?.scrollIntoView({ block: 'nearest' });
}

function onSearchEnter() {
  // Typed faster than the debounce: answer this text, not the previous one.
  if (searchTimer || isSearching.value) {
    runSearchNow();
    return;
  }
  const hit = orderedResults.value[activeIndex.value];
  if (searchMode.value && hit) openSearchResult(hit);
  else runSearchNow();
}

function onSearchEsc() {
  cancelPendingSearch();
  clearSearch();
  searchFieldRef.value?.blur();
}

// Clears the field first, so the tree is back before it is opened down to the hit.
function openSearchResult(hit: WarehouseSearchHit) {
  cancelPendingSearch();
  clearSearch();
  searchFieldRef.value?.blur();
  navigateToSearchResult(hit);
}

/** The name split around the first case-insensitive occurrence of the query. */
function highlight(name: string): { text: string; match: boolean }[] {
  const q = searchText.value.toLowerCase();
  const at = q ? name.toLowerCase().indexOf(q) : -1;
  if (at < 0) return [{ text: name, match: false }];
  return [
    { text: name.slice(0, at), match: false },
    { text: name.slice(at, at + q.length), match: true },
    { text: name.slice(at + q.length), match: false },
  ].filter((p) => p.text);
}

// Search is scoped to one warehouse; another one's results mean nothing here.
watch(searchWarehouseId, () => {
  cancelPendingSearch();
  clearSearch();
});

/**
 * Bring the search into view and focus it: unfold the tree first when the page
 * folded it away, then wait for the unfold to lay the field out.
 */
function focusSearch() {
  if (!searchWarehouseId.value) return;
  const wasFolded = visualStore.isNavigationCollapsed;
  visualStore.isNavigationCollapsed = false;
  nextTick(() => {
    searchFieldRef.value?.focus();
    // v-expand-x-transition keeps the column hidden for its duration.
    if (wasFolded) setTimeout(() => searchFieldRef.value?.focus(), 250);
  });
}

// The magnifier beside a folded tree's toggle (EntityIdentityRow) asks for it.
watch(
  () => visualStore.treeSearchFocusRequest,
  () => {
    if (!props.pickable) focusSearch();
  },
);

/** `/` anywhere except while typing, as on GitHub. Navigation trees only. */
function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const t = e.target as HTMLElement | null;
  if (
    t &&
    (t.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) ||
      t.closest('.cm-editor, [contenteditable="true"]'))
  )
    return;
  if (!searchWarehouseId.value) return;
  e.preventDefault();
  focusSearch();
}

onMounted(() => {
  if (!props.pickable) window.addEventListener('keydown', onGlobalKeydown);
});
onBeforeUnmount(() => {
  cancelPendingSearch();
  window.removeEventListener('keydown', onGlobalKeydown);
});

/** Which mark a warehouse wears; shared with SQL so the two trees cannot drift. */
function warehouseIcon(
  item: Pick<TreeItem, 'storageType' | 'storageFlavor' | 'storageEndpoint'>,
): IconSpec {
  return warehouseIconSpec(item, visualStore.themeLight);
}

// ── Pins ──────────────────────────────────────────────────────────────

// Shared with SQL: one list, narrowed to the warehouse this tree shows.
const {
  pins: pinnedObjects,
  isPinned,
  togglePin: togglePinTarget,
  unpin,
  collapsed: pinsCollapsed,
} = usePinnedObjects({
  warehouseFilter: () => props.warehouseId || selectedSearchWarehouse.value,
});

const PINNABLE_TYPES = ['warehouse', 'namespace', 'table', 'view', 'generic-table'];

// As a picker (maintenance: tables only), a pin it cannot pick would do nothing.
const visiblePins = computed(() =>
  props.pickable ? pinnedObjects.value.filter((p) => canPick(p.type)) : pinnedObjects.value,
);

function isPinnable(item: TreeItem): boolean {
  return PINNABLE_TYPES.includes(item.type) && (item.type === 'warehouse' || !!item.namespaceId);
}

/** Warehouse nodes by id, rendered or still behind "Load more". */
const warehouseNodes = computed(
  () =>
    new Map(
      [...treeItems.value, ...pendingWarehouses.value]
        .filter((item) => item.type === 'warehouse')
        .map((item) => [item.warehouseId, item]),
    ),
);

function pinWarehouseName(pin: PinnedObject): string {
  return warehouseNodes.value.get(pin.warehouseId)?.name ?? pin.warehouseName;
}

function pinIcon(pin: PinnedObject): IconSpec {
  switch (pin.type) {
    case 'warehouse':
      return warehouseIcon(warehouseNodes.value.get(pin.warehouseId) ?? {});
    case 'namespace':
      return { icon: 'mdi-folder-outline' };
    case 'view':
      return { icon: 'mdi-eye-outline' };
    case 'table':
      return { src: icebergIcon };
    default: {
      const src = formatIcon(pin.format);
      return src ? { src } : { icon: 'mdi-alpha-g' };
    }
  }
}

function togglePin(item: TreeItem) {
  togglePinTarget({
    type: item.type,
    warehouseId: item.warehouseId,
    namespaceId: item.namespaceId,
    name: item.name,
    warehouseName: warehouseNodes.value.get(item.warehouseId)?.name ?? '',
    format: item.type === 'generic-table' ? item.format : undefined,
  });
}

/** Open a pin like clicking its row: reveal it in the tree, then navigate (or pick). */
async function openPin(pin: PinnedObject) {
  // A pin can outlive its warehouse (deleted, or no longer visible to you).
  if (!warehouseNodes.value.has(pin.warehouseId)) {
    visualStore.setSnackbarMsg({
      function: 'openPin',
      text: 'That warehouse is no longer available. Unpin it to remove it from the list.',
      ttl: 4000,
      ts: Date.now(),
      type: Type.WARNING,
    });
    return;
  }
  await expandTreeToPath(pin.warehouseId, pin.namespaceId);
  saveWarehouseSubtreeState(pin.warehouseId);
  const target = {
    type: pin.type,
    warehouseId: pin.warehouseId,
    namespaceId: pin.namespaceId || undefined,
    name: pin.type === 'namespace' ? pin.namespaceId.split('.').pop()! : pin.name,
  };
  if (props.pickable) {
    if (canPick(pin.type)) emit('pick', target);
    return;
  }
  emit('navigate', target);
}

// ── Status rows ───────────────────────────────────────────────────────

function statusNode(parent: TreeItem, kind: TreeItem['statusKind'], text: string): TreeItem {
  return {
    id: `status-${parent.id}`,
    name: text,
    type: 'status',
    statusKind: kind,
    retryOf: parent.id,
    warehouseId: parent.warehouseId,
    loaded: true,
  };
}

/**
 * Keep the node open and say what went wrong in place of its children. It used
 * to collapse back with a snackbar, which left nothing on screen once the
 * snackbar was gone.
 */
function showLoadFailure(item: TreeItem, error: any) {
  item.children = [
    isForbiddenError(error) || isNotFoundError(error)
      ? statusNode(item, 'forbidden', 'No access')
      : statusNode(item, 'error', "Couldn't load"),
  ];
  item.loaded = true;
  treeItems.value = [...treeItems.value];
}

async function retryLoad(status: TreeItem) {
  const parent = status.retryOf ? findItemById(treeItems.value, status.retryOf) : null;
  if (!parent) return;
  parent.loaded = false;
  parent.children = [];
  treeItems.value = [...treeItems.value];
  if (parent.type === 'warehouse') await loadNamespacesForWarehouse(parent);
  else if (parent.type === 'namespace') await loadChildrenForNamespace(parent);
}

// Expand tree to show the full path for a search result (warehouse → ns → subns → item)
async function expandTreeToPath(warehouseId: string, namespacePath: string | string[]) {
  // 1. Find and expand the warehouse node. On the project-wide tree the target
  //    may sit past the first rendered page, so page up to it first.
  const warehouseNodeId = `warehouse-${warehouseId}`;
  await ensureWarehouseRendered(warehouseId);
  let warehouseNode = findItemById(treeItems.value, warehouseNodeId);

  if (!warehouseNode) return; // Warehouse not in tree

  if (!warehouseNode.loaded) {
    await loadNamespacesForWarehouse(warehouseNode);
  }
  if (!openedItems.value.includes(warehouseNodeId)) {
    openedItems.value = [...openedItems.value, warehouseNodeId];
  }

  // 2. Walk down the namespace path segments: e.g. "finance.sub.deep" → ["finance", "finance.sub", "finance.sub.deep"]
  // Segments as given when known (a segment may itself contain a dot).
  const segments = Array.isArray(namespacePath) ? namespacePath : namespacePath.split('.');
  let currentPath = '';

  for (let i = 0; i < segments.length; i++) {
    currentPath = i === 0 ? segments[0] : `${currentPath}.${segments[i]}`;
    const nsNodeId = `namespace-${warehouseId}-${currentPath}`;
    const nsNode = findItemById(treeItems.value, nsNodeId);

    if (!nsNode) break; // Node not found at this level, stop

    if (!nsNode.loaded) {
      await loadChildrenForNamespace(nsNode);
    }
    if (!openedItems.value.includes(nsNodeId)) {
      openedItems.value = [...openedItems.value, nsNodeId];
    }
  }
}

// Save the expanded state for a specific warehouse so the target page tree picks it up
// This handles the case where the "all warehouses" tree (storageKey=projectId)
// navigates to a warehouse-specific page (storageKey=projectId-warehouseId)
function saveWarehouseSubtreeState(warehouseId: string) {
  const warehouseNodeId = `warehouse-${warehouseId}`;
  const warehouseNode = findItemById(treeItems.value, warehouseNodeId);
  if (!warehouseNode) return;

  const warehouseSpecificKey = `${projectId.value}-${warehouseId}`;

  // Hand the target page only the expansion state; it fetches its own nodes.
  visualStore.warehouseTreeState[warehouseSpecificKey] = {
    openedItems: openedItems.value.filter(
      (id) => id === warehouseNodeId || id.includes(warehouseId),
    ),
  };
}

// Navigate to a search result
async function navigateToSearchResult(hit: WarehouseSearchHit) {
  const result = { ...hit, namespaceId: hit.namespace };
  // No permission pre-check: the detail page renders a friendly not-found /
  // forbidden alert inline, so we always navigate (or emit pick) and let it
  // handle the error state.

  // Expand the tree to show the full path to this item
  await expandTreeToPath(
    result.warehouseId,
    hit.namespacePath?.length ? hit.namespacePath : result.namespaceId,
  );

  // Save the expanded warehouse subtree to the warehouse-specific storage key
  // so the target page's tree instance picks up the expanded state
  saveWarehouseSubtreeState(result.warehouseId);

  // Dismiss search results so the tree is visible
  dismissSearch();

  // In pickable mode the tree is a resource picker (e.g. Cedar Resolve) — emit
  // `pick` so the consumer can set selection state. Otherwise behave as a
  // navigation tree and emit `navigate` for the consumer to route on.
  if (props.pickable && canPick(result.type)) {
    emit('pick', {
      type: result.type,
      warehouseId: result.warehouseId,
      namespaceId: result.namespaceId,
      name: result.name,
      id: result.id,
    });
    return;
  }

  emit('navigate', {
    type: result.type,
    warehouseId: result.warehouseId,
    namespaceId: result.namespaceId,
    name: result.name,
    id: result.id,
  });
}

// Helper function to convert namespace path from API format to display format
// function apiFormatToNamespacePath(apiPath: string): string {
//   return apiPath.split('\x1F').join('.');
// }

// Helper function to convert namespace path with dots to API format
function namespacePathToApiFormat(nsPath: string): string {
  return nsPath.split('.').join('\x1F');
}

// Load all warehouses
/** Warehouse nodes fetched but not yet rendered — see WAREHOUSE_LOAD_MORE_ID. */
const pendingWarehouses = ref<TreeItem[]>([]);

function warehouseNode(warehouse: any): TreeItem {
  const sp = warehouse['storage-profile'];
  return {
    id: `warehouse-${warehouse.id}`,
    name: warehouse.name,
    type: 'warehouse' as const,
    warehouseId: warehouse.id,
    children: [],
    loaded: false,
    storageType: sp?.type,
    storageFlavor: sp?.flavor,
    storageEndpoint: sp?.endpoint,
  };
}

function warehouseLoadMoreNode(): TreeItem {
  return {
    id: WAREHOUSE_LOAD_MORE_ID,
    name: `Load more… (${pendingWarehouses.value.length} remaining)`,
    type: 'load-more',
    warehouseId: '',
    loaded: true,
  };
}

/** Render one more page of warehouses. The list endpoint has no paging, so the
 *  cut is ours: the cost here is DOM nodes, not bytes on the wire. */
function appendWarehousePage() {
  const next = pendingWarehouses.value.splice(0, TREE_PAGE_SIZE);
  const rendered = treeItems.value.filter((item) => item.id !== WAREHOUSE_LOAD_MORE_ID);
  treeItems.value = [
    ...rendered,
    ...next,
    ...(pendingWarehouses.value.length > 0 ? [warehouseLoadMoreNode()] : []),
  ];
}

/**
 * Which load is current. A project switch and a warehouse-prop change fire
 * their own reload, so two can be in flight at once — and the one that answers
 * last wins the tree regardless of which selection it was asked for.
 */
let loadRequestId = 0;

async function loadWarehouses() {
  const requestId = ++loadRequestId;
  const forWarehouse = props.warehouseId;
  const forProject = projectId.value;
  // Still the load everyone is waiting for, and still for the selection that
  // asked for it.
  const isCurrent = () =>
    requestId === loadRequestId &&
    props.warehouseId === forWarehouse &&
    projectId.value === forProject;

  isLoading.value = true;
  try {
    // A warehouse-scoped tree shows exactly one node, so ask for that one
    // warehouse instead of fetching every warehouse in the project to throw
    // all but one away.
    if (forWarehouse) {
      const warehouse: any = await functions.getWarehouse(forWarehouse, false);
      if (!warehouse || !isCurrent()) return;
      pendingWarehouses.value = [];
      treeItems.value = [warehouseNode({ ...warehouse, id: warehouse.id ?? forWarehouse })];
      openedItems.value = [treeItems.value[0].id];
      return;
    }

    const response = await functions.listWarehouses(false);
    if (!isCurrent()) return;
    if (response && response.warehouses) {
      const nodes = response.warehouses.map(warehouseNode).sort(compareByName);
      pendingWarehouses.value = nodes.slice(TREE_PAGE_SIZE);
      treeItems.value = [
        ...nodes.slice(0, TREE_PAGE_SIZE),
        ...(pendingWarehouses.value.length > 0 ? [warehouseLoadMoreNode()] : []),
      ];
      // Reloading resets to the first page; a pick beyond it would be parked
      // again and the filtered tree would go blank.
      if (selectedSearchWarehouse.value)
        await ensureWarehouseRendered(selectedSearchWarehouse.value);
    }
  } catch (error) {
    // A superseded load failing is not news; the load that replaced it reports
    // its own outcome.
    if (isCurrent()) logError('loadWarehouses', error);
  } finally {
    // Only the newest load owns the flag, or the first to finish clears the
    // spinner while a later one is still running.
    if (requestId === loadRequestId) isLoading.value = false;
  }
}

/** Make sure a warehouse is rendered even when it sits past the first page. */
async function ensureWarehouseRendered(warehouseId: string) {
  const nodeId = `warehouse-${warehouseId}`;
  if (findItemById(treeItems.value, nodeId)) return;
  while (pendingWarehouses.value.length > 0 && !findItemById(treeItems.value, nodeId)) {
    appendWarehousePage();
  }
}

// Refresh warehouses while preserving expanded state
async function refreshWarehouses() {
  const previouslyOpened = [...openedItems.value];

  // Reload warehouse list from server
  await loadWarehouses();

  // Sort opened nodes by depth (parents first) so children are reachable after parent loads.
  // IDs are like "warehouse-<uuid>" or "namespace-<uuid>-ns.sub.child".
  // Depth: warehouses = 0, namespaces = 1 + number of dots in the namespace portion.
  function nodeDepth(id: string): number {
    if (id.startsWith('warehouse-')) return 0;
    if (id.startsWith('namespace-')) {
      // Extract namespace path after "namespace-<uuid>-"
      const parts = id.split('-');
      // parts: ["namespace", ...uuid parts (5), namespacePath...]
      const nsPart = parts.slice(6).join('-');
      return 1 + (nsPart.match(/\./g) || []).length;
    }
    return 999; // tables/views shouldn't be in opened list
  }
  const sorted = previouslyOpened.sort((a, b) => nodeDepth(a) - nodeDepth(b));

  // Re-expand previously opened nodes by reloading their children
  for (const nodeId of sorted) {
    const item = findItemById(treeItems.value, nodeId);
    if (item) {
      if (item.type === 'warehouse') {
        await loadNamespacesForWarehouse(item);
      } else if (item.type === 'namespace') {
        await loadChildrenForNamespace(item);
      }
    }
  }

  // Restore opened state, filtering out any nodes that no longer exist
  openedItems.value = previouslyOpened.filter((id) => findItemById(treeItems.value, id));
}

// Load namespaces for a warehouse
async function loadNamespacesForWarehouse(item: TreeItem) {
  if (item.loaded) return;

  try {
    const response = await functions.listNamespaces(
      item.warehouseId,
      undefined,
      undefined,
      false,
      TREE_PAGE_SIZE,
    );

    if (response && response.namespaces) {
      // Build a map of existing children to preserve their loaded state
      const existingChildrenById = new Map<string, TreeItem>();
      if (item.children) {
        for (const child of item.children) {
          existingChildrenById.set(child.id, child);
        }
      }

      const namespaceItems: TreeItem[] = response.namespaces.map((ns: string[]) => {
        // ns is already an array like ["f-inance"] or ["finance", "sub"]
        const namespacePath = ns.join('.');
        const displayName = ns[ns.length - 1]; // Display only the last segment
        const childId = `namespace-${item.warehouseId}-${namespacePath}`;

        // Reuse existing node to preserve its loaded children
        const existing = existingChildrenById.get(childId);
        if (existing) {
          existing.name = displayName;
          return existing;
        }

        return {
          id: childId,
          name: displayName,
          type: 'namespace' as const,
          warehouseId: item.warehouseId,
          namespaceId: namespacePath,
          children: [],
          loaded: false,
        };
      });

      item.children = namespaceItems.sort(compareByName);
      item.loaded = true;

      // Store pagination token and add load-more node if needed.
      // Only honor the token when the page came back full — some backends return a
      // non-empty token on partial/final pages.
      const nsToken = response['next-page-token'];
      if (nsToken && (response.namespaces?.length ?? 0) >= TREE_PAGE_SIZE) {
        pageTokens.value[item.id] = { namespaces: nsToken };
        namespaceItems.push({
          id: `load-more-${item.id}`,
          name: 'Load more…',
          type: 'load-more',
          warehouseId: item.warehouseId,
          loaded: true,
          loadMoreTypes: ['namespace'],
        });
      } else {
        delete pageTokens.value[item.id];
      }
      if (!namespaceItems.length) namespaceItems.push(statusNode(item, 'empty', 'No namespaces'));

      // Force reactivity by creating a new array reference
      treeItems.value = [...treeItems.value];
    }
  } catch (error: any) {
    logError('[WhNavTree] loadNamespacesForWarehouse', error);
    showLoadFailure(item, error);
  }
}

// Load sub-namespaces, tables and views for a namespace
async function loadChildrenForNamespace(item: TreeItem) {
  if (item.loaded || !item.namespaceId) return;

  const apiNamespace = namespacePathToApiFormat(item.namespaceId);

  // Build a map of existing children so we can preserve their loaded state (e.g. expanded
  // sub-namespaces that already have their tables/views loaded).
  const existingChildrenById = new Map<string, TreeItem>();
  if (item.children) {
    for (const child of item.children) {
      existingChildrenById.set(child.id, child);
    }
  }

  // Load sub-namespaces, tables, views and generic tables in parallel.
  // Use Promise.allSettled so a 403 on one resource type doesn't block the others.
  const [namespacesResult, tablesResult, viewsResult, genericTablesResult] =
    await Promise.allSettled([
      functions.listNamespaces(item.warehouseId, apiNamespace, undefined, false, TREE_PAGE_SIZE),
      functions.listTables(item.warehouseId, apiNamespace, undefined, false, TREE_PAGE_SIZE),
      functions.listViews(item.warehouseId, apiNamespace, undefined, false, TREE_PAGE_SIZE),
      functions.listGenericTables(item.warehouseId, apiNamespace, undefined, false, TREE_PAGE_SIZE),
    ]);

  // If all four failed, say so in place of the children (one refusal is
  // the usual reason, so its error speaks for the lot).
  if (
    namespacesResult.status === 'rejected' &&
    tablesResult.status === 'rejected' &&
    viewsResult.status === 'rejected' &&
    genericTablesResult.status === 'rejected'
  ) {
    logError('[WhNavTree] loadChildrenForNamespace', namespacesResult.reason);
    showLoadFailure(item, namespacesResult.reason);
    return;
  }

  const children: TreeItem[] = [];

  // Add sub-namespaces (if that call succeeded)
  if (namespacesResult.status === 'fulfilled') {
    const namespacesResponse = namespacesResult.value;
    if (namespacesResponse && namespacesResponse.namespaces) {
      namespacesResponse.namespaces.forEach((ns: string[]) => {
        // API returns full namespace path, not relative
        const subNamespacePath = ns.join('.');
        const displayName = ns[ns.length - 1];
        const childId = `namespace-${item.warehouseId}-${subNamespacePath}`;

        // Reuse existing node to preserve its loaded children (tables/views)
        const existing = existingChildrenById.get(childId);
        if (existing) {
          existing.name = displayName;
          children.push(existing);
        } else {
          children.push({
            id: childId,
            name: displayName,
            type: 'namespace',
            warehouseId: item.warehouseId,
            namespaceId: subNamespacePath,
            children: [],
            loaded: false,
          });
        }
      });
    }
  }

  // Add tables (if that call succeeded)
  if (tablesResult.status === 'fulfilled') {
    const tablesResponse = tablesResult.value;
    if (tablesResponse && tablesResponse.identifiers) {
      tablesResponse.identifiers.forEach((table: any) => {
        children.push({
          id: `table-${item.warehouseId}-${item.namespaceId}-${table.name}`,
          name: table.name,
          type: 'table',
          warehouseId: item.warehouseId,
          namespaceId: item.namespaceId,
          format: 'iceberg',
          loaded: true,
        });
      });
    }
  }

  // Add views (if that call succeeded)
  if (viewsResult.status === 'fulfilled') {
    const viewsResponse = viewsResult.value;
    if (viewsResponse && viewsResponse.identifiers) {
      viewsResponse.identifiers.forEach((view: any) => {
        children.push({
          id: `view-${item.warehouseId}-${item.namespaceId}-${view.name}`,
          name: view.name,
          type: 'view',
          warehouseId: item.warehouseId,
          namespaceId: item.namespaceId,
          loaded: true,
        });
      });
    }
  }

  // Add generic tables (if that call succeeded)
  if (genericTablesResult.status === 'fulfilled') {
    const gtResponse = genericTablesResult.value;
    if (gtResponse && gtResponse.identifiers) {
      gtResponse.identifiers.forEach((gt: any) => {
        children.push({
          id: `generic-table-${item.warehouseId}-${item.namespaceId}-${gt.name}`,
          name: gt.name,
          type: 'generic-table',
          warehouseId: item.warehouseId,
          namespaceId: item.namespaceId,
          format: gt.format || 'generic',
          loaded: true,
        });
      });
    }
  }

  item.children = children.sort(compareTreeItems);
  item.loaded = true;

  // Track pagination tokens for this namespace node.
  // Treat a token as "more available" only if the page came back full —
  // some backends return a non-empty token even on a partial/final page.
  const tokens: {
    namespaces?: string;
    tables?: string;
    views?: string;
    genericTables?: string;
  } = {};
  if (
    namespacesResult.status === 'fulfilled' &&
    namespacesResult.value?.['next-page-token'] &&
    (namespacesResult.value.namespaces?.length ?? 0) >= TREE_PAGE_SIZE
  ) {
    tokens.namespaces = namespacesResult.value['next-page-token'];
  }
  if (
    tablesResult.status === 'fulfilled' &&
    tablesResult.value?.['next-page-token'] &&
    (tablesResult.value.identifiers?.length ?? 0) >= TREE_PAGE_SIZE
  ) {
    tokens.tables = tablesResult.value['next-page-token'];
  }
  if (
    viewsResult.status === 'fulfilled' &&
    viewsResult.value?.['next-page-token'] &&
    (viewsResult.value.identifiers?.length ?? 0) >= TREE_PAGE_SIZE
  ) {
    tokens.views = viewsResult.value['next-page-token'];
  }
  if (
    genericTablesResult.status === 'fulfilled' &&
    genericTablesResult.value?.['next-page-token'] &&
    (genericTablesResult.value.identifiers?.length ?? 0) >= TREE_PAGE_SIZE
  ) {
    tokens.genericTables = genericTablesResult.value['next-page-token'];
  }

  const loadMoreTypes: ('namespace' | 'table' | 'view' | 'generic-table')[] = [];
  if (tokens.namespaces) loadMoreTypes.push('namespace');
  if (tokens.tables) loadMoreTypes.push('table');
  if (tokens.views) loadMoreTypes.push('view');
  if (tokens.genericTables) loadMoreTypes.push('generic-table');

  if (loadMoreTypes.length > 0) {
    pageTokens.value[item.id] = tokens;
    children.push({
      id: `load-more-${item.id}`,
      name: 'Load more…',
      type: 'load-more',
      warehouseId: item.warehouseId,
      namespaceId: item.namespaceId,
      loaded: true,
      loadMoreTypes,
    });
  } else {
    delete pageTokens.value[item.id];
  }
  if (!children.length) children.push(statusNode(item, 'empty', 'No namespaces, tables or views'));

  // Force reactivity by creating a new array reference
  treeItems.value = [...treeItems.value];
}

// Handle "Load more…" node clicks — fetch next page and append results
async function handleLoadMore(loadMoreItem: TreeItem) {
  // Root level: warehouses are paged in memory, not over the wire.
  if (loadMoreItem.id === WAREHOUSE_LOAD_MORE_ID) {
    appendWarehousePage();
    return;
  }

  // Find the parent node (the namespace or warehouse that owns this load-more node)
  const parentId = loadMoreItem.id.replace('load-more-', '');
  const parent = findItemById(treeItems.value, parentId);
  if (!parent || !parent.children) return;

  const tokens = pageTokens.value[parentId];
  if (!tokens) return;

  // Update the load-more node to show loading state
  loadMoreItem.name = 'Loading…';
  treeItems.value = [...treeItems.value];

  try {
    // If parent is a warehouse, load more namespaces
    if (parent.type === 'warehouse' && tokens.namespaces) {
      const response = await functions.listNamespaces(
        parent.warehouseId,
        undefined,
        tokens.namespaces,
        false,
        TREE_PAGE_SIZE,
      );

      // Remove the old load-more node
      parent.children = parent.children.filter((c) => c.id !== loadMoreItem.id);

      if (response?.namespaces) {
        response.namespaces.forEach((ns: string[]) => {
          const namespacePath = ns.join('.');
          const displayName = ns[ns.length - 1];
          parent.children!.push({
            id: `namespace-${parent.warehouseId}-${namespacePath}`,
            name: displayName,
            type: 'namespace',
            warehouseId: parent.warehouseId,
            namespaceId: namespacePath,
            children: [],
            loaded: false,
          });
        });
      }

      // Add new load-more only when the page came back full
      if (response?.['next-page-token'] && (response.namespaces?.length ?? 0) >= TREE_PAGE_SIZE) {
        pageTokens.value[parentId] = { namespaces: response['next-page-token'] };
        parent.children.push({
          id: `load-more-${parentId}`,
          name: 'Load more…',
          type: 'load-more',
          warehouseId: parent.warehouseId,
          loaded: true,
          loadMoreTypes: ['namespace'],
        });
      } else {
        delete pageTokens.value[parentId];
      }
    }

    // If parent is a namespace, load more namespaces/tables/views
    if (parent.type === 'namespace' && parent.namespaceId) {
      const apiNamespace = namespacePathToApiFormat(parent.namespaceId);

      // Build parallel calls for whichever types still have tokens
      const calls: Promise<any>[] = [];
      const callTypes: string[] = [];
      if (tokens.namespaces) {
        calls.push(
          functions.listNamespaces(
            parent.warehouseId,
            apiNamespace,
            tokens.namespaces,
            false,
            TREE_PAGE_SIZE,
          ),
        );
        callTypes.push('namespaces');
      }
      if (tokens.tables) {
        calls.push(
          functions.listTables(
            parent.warehouseId,
            apiNamespace,
            tokens.tables,
            false,
            TREE_PAGE_SIZE,
          ),
        );
        callTypes.push('tables');
      }
      if (tokens.views) {
        calls.push(
          functions.listViews(
            parent.warehouseId,
            apiNamespace,
            tokens.views,
            false,
            TREE_PAGE_SIZE,
          ),
        );
        callTypes.push('views');
      }
      if (tokens.genericTables) {
        calls.push(
          functions.listGenericTables(
            parent.warehouseId,
            apiNamespace,
            tokens.genericTables,
            false,
            TREE_PAGE_SIZE,
          ),
        );
        callTypes.push('genericTables');
      }

      const results = await Promise.allSettled(calls);

      // Remove the old load-more node
      parent.children = parent.children.filter((c) => c.id !== loadMoreItem.id);

      const newTokens: {
        namespaces?: string;
        tables?: string;
        views?: string;
        genericTables?: string;
      } = {};

      results.forEach((result, idx) => {
        if (result.status !== 'fulfilled') return;
        const data = result.value;
        const type = callTypes[idx];

        if (type === 'namespaces' && data?.namespaces) {
          data.namespaces.forEach((ns: string[]) => {
            const subPath = ns.join('.');
            parent.children!.push({
              id: `namespace-${parent.warehouseId}-${subPath}`,
              name: ns[ns.length - 1],
              type: 'namespace',
              warehouseId: parent.warehouseId,
              namespaceId: subPath,
              children: [],
              loaded: false,
            });
          });
          if (data['next-page-token'] && (data.namespaces?.length ?? 0) >= TREE_PAGE_SIZE) {
            newTokens.namespaces = data['next-page-token'];
          }
        }

        if (type === 'tables' && data?.identifiers) {
          data.identifiers.forEach((table: any) => {
            parent.children!.push({
              id: `table-${parent.warehouseId}-${parent.namespaceId}-${table.name}`,
              name: table.name,
              type: 'table',
              warehouseId: parent.warehouseId,
              namespaceId: parent.namespaceId,
              format: 'iceberg',
              loaded: true,
            });
          });
          if (data['next-page-token'] && (data.identifiers?.length ?? 0) >= TREE_PAGE_SIZE) {
            newTokens.tables = data['next-page-token'];
          }
        }

        if (type === 'views' && data?.identifiers) {
          data.identifiers.forEach((view: any) => {
            parent.children!.push({
              id: `view-${parent.warehouseId}-${parent.namespaceId}-${view.name}`,
              name: view.name,
              type: 'view',
              warehouseId: parent.warehouseId,
              namespaceId: parent.namespaceId,
              loaded: true,
            });
          });
          if (data['next-page-token'] && (data.identifiers?.length ?? 0) >= TREE_PAGE_SIZE) {
            newTokens.views = data['next-page-token'];
          }
        }

        if (type === 'genericTables' && data?.identifiers) {
          data.identifiers.forEach((gt: any) => {
            parent.children!.push({
              id: `generic-table-${parent.warehouseId}-${parent.namespaceId}-${gt.name}`,
              name: gt.name,
              type: 'generic-table',
              warehouseId: parent.warehouseId,
              namespaceId: parent.namespaceId,
              format: gt.format || 'generic',
              loaded: true,
            });
          });
          if (data['next-page-token'] && (data.identifiers?.length ?? 0) >= TREE_PAGE_SIZE) {
            newTokens.genericTables = data['next-page-token'];
          }
        }
      });

      // Add new load-more node if any tokens remain
      const loadMoreTypes: ('namespace' | 'table' | 'view' | 'generic-table')[] = [];
      if (newTokens.namespaces) loadMoreTypes.push('namespace');
      if (newTokens.tables) loadMoreTypes.push('table');
      if (newTokens.views) loadMoreTypes.push('view');
      if (newTokens.genericTables) loadMoreTypes.push('generic-table');

      if (loadMoreTypes.length > 0) {
        pageTokens.value[parentId] = newTokens;
        parent.children.push({
          id: `load-more-${parentId}`,
          name: 'Load more…',
          type: 'load-more',
          warehouseId: parent.warehouseId,
          namespaceId: parent.namespaceId,
          loaded: true,
          loadMoreTypes,
        });
      } else {
        delete pageTokens.value[parentId];
      }
    }
    parent.children.sort(compareTreeItems);
  } catch (error: any) {
    logError('[WhNavTree] handleLoadMore', error);
    // Restore the label
    loadMoreItem.name = 'Load more…';
  }

  treeItems.value = [...treeItems.value];
}

// Watch for opened items changes and load children
watch(openedItems, async (newOpened, oldOpened) => {
  // Find newly opened items
  const newlyOpened = newOpened.filter((id) => !oldOpened.includes(id));

  for (const itemId of newlyOpened) {
    // Find the item in the tree
    const item = findItemById(treeItems.value, itemId);
    if (item && !item.loaded) {
      if (item.type === 'warehouse') {
        await loadNamespacesForWarehouse(item);
      } else if (item.type === 'namespace') {
        await loadChildrenForNamespace(item);
      }
    }
  }

  // Find newly closed items and mark them for reload
  const newlyClosed = oldOpened.filter((id) => !newOpened.includes(id));

  for (const itemId of newlyClosed) {
    const item = findItemById(treeItems.value, itemId);
    if (item && (item.type === 'warehouse' || item.type === 'namespace')) {
      // Mark as not loaded so it will refresh when expanded again
      item.loaded = false;
      // Force reactivity
      treeItems.value = [...treeItems.value];
    }
  }
});

// Helper to find item by ID in tree
function findItemById(items: TreeItem[], id: string): TreeItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    if (item.children) {
      const found = findItemById(item.children, id);
      if (found) return found;
    }
  }
  return null;
}

async function handleNavigate(item: TreeItem) {
  if (item.type === 'warehouse') {
    emit('navigate', {
      type: item.type,
      warehouseId: item.warehouseId,
      name: item.name,
      id: item.id,
    });
    return;
  }

  // For namespaces, navigate directly — individual tabs handle 403
  if (item.type === 'namespace') {
    saveWarehouseSubtreeState(item.warehouseId);
    emit('navigate', {
      type: item.type,
      warehouseId: item.warehouseId,
      namespaceId: item.namespaceId,
      name: item.name,
      id: item.id,
    });
    return;
  }

  // No permission pre-check for tables / views / generic tables. The detail
  // pages already render a friendly not-found / forbidden v-alert inline, so
  // blocking navigation here adds a wasted round-trip and prevents the user
  // from even seeing the resource breadcrumbs.

  // Save warehouse subtree state so the target page's tree picks up the expanded state
  saveWarehouseSubtreeState(item.warehouseId);

  emit('navigate', {
    type: item.type,
    warehouseId: item.warehouseId,
    namespaceId: item.namespaceId,
    name: item.name,
    id: item.id,
  });
}

function navigateToTab(item: TreeItem, tab: string) {
  if (item.type !== 'namespace' || !item.namespaceId) return;

  saveWarehouseSubtreeState(item.warehouseId);

  // Emit as a namespace navigation with the requested tab.
  // The consuming app should build the namespace URL and pass the tab as a query param.
  emit('navigate', {
    type: item.type,
    warehouseId: item.warehouseId,
    namespaceId: item.namespaceId,
    name: item.name,
    id: item.id,
    tab,
  });
}

onMounted(async () => {
  // Always load fresh. The previous cache-restore path re-listed warehouses
  // anyway to drop deleted ones, so the stored tree saved no request — it only
  // added a stale copy to reconcile and a large localStorage write per change.
  await loadWarehouses();

  const savedOpened = visualStore.warehouseTreeState[storageKey.value]?.openedItems ?? [];
  if (savedOpened.length > 0) {
    const rendered = new Set(treeItems.value.map((item) => item.id));
    // Only warehouse nodes exist at this point; deeper ids are re-opened by
    // expandTreeToPath or by the user, once their children are fetched.
    openedItems.value = savedOpened.filter((id) => rendered.has(id));
  }

  if (props.warehouseId && props.activeNamespacePath) {
    await expandTreeToPath(props.warehouseId, props.activeNamespacePath);
  }
});

// Only the opened ids are stored, and only when they change: a deep watch over
// the whole tree fired on every child load and re-serialised the lot.
watch(
  openedItems,
  () => {
    if (storageKey.value) {
      visualStore.warehouseTreeState[storageKey.value] = { openedItems: openedItems.value };
    }
  },
  { deep: true },
);

// Watch for project changes and reload warehouses
watch(projectId, () => {
  loadWarehouses();
});

// Watch for warehouseId changes and reload (filtering mode)
watch(
  () => props.warehouseId,
  (newId) => {
    // Sync the warehouse selector when prop changes
    if (newId) {
      selectedSearchWarehouse.value = newId;
    }

    // Always reload fresh data when warehouse filter changes
    loadWarehouses();
  },
);

// Watch for activeNamespacePath changes and auto-expand tree to match current route
watch(
  () => props.activeNamespacePath,
  async (newPath) => {
    if (newPath && props.warehouseId) {
      await expandTreeToPath(props.warehouseId, newPath);
    }
  },
);

// Watch for warehouse list changes (rename, add, delete) — use refreshWarehouses to preserve expansion state
watch(
  () => visualStore.warehouseListRefreshSignal,
  async () => {
    await refreshWarehouses();
  },
);

// Watch for navTreeRefreshSignal to reload specific nodes when objects are created/deleted
watch(
  () => visualStore.navTreeRefreshSignal,
  async (signal) => {
    if (!signal.warehouseId) return;
    // Only react if this tree instance shows the affected warehouse
    if (props.warehouseId && props.warehouseId !== signal.warehouseId) return;

    if (signal.namespaceId) {
      // A namespace's children changed (table/view/sub-namespace created or deleted)
      const nodeId = `namespace-${signal.warehouseId}-${signal.namespaceId}`;
      const node = findItemById(treeItems.value, nodeId);
      if (node) {
        node.loaded = false;
        await loadChildrenForNamespace(node);
        // Ensure the node is expanded so the new child is visible
        if (!openedItems.value.includes(nodeId)) {
          openedItems.value = [...openedItems.value, nodeId];
        }
      }
    } else {
      // Warehouse-level change (namespace created/deleted at root)
      const nodeId = `warehouse-${signal.warehouseId}`;
      const node = findItemById(treeItems.value, nodeId);
      if (node) {
        node.loaded = false;
        await loadNamespacesForWarehouse(node);
        if (!openedItems.value.includes(nodeId)) {
          openedItems.value = [...openedItems.value, nodeId];
        }
      }
    }
  },
  { deep: true },
);

// Clean up on unmount
onBeforeUnmount(() => {
  if (storageKey.value) {
    visualStore.warehouseTreeState[storageKey.value] = { openedItems: openedItems.value };
  }
});
</script>

<style scoped>
/* Warehouses 14px, everything inside them 13px — in line with the console's
   lists rather than caption-sized. */
.tree-view {
  font-size: 0.8125rem;
  min-width: max-content;
  background-color: transparent !important;
}

/* Force transparency on all treeview internal components */
.tree-view :deep(.v-treeview),
.tree-view :deep(.v-treeview-node),
.tree-view :deep(.v-treeview-node__root),
.tree-view :deep(.v-list),
.tree-view :deep(.v-list-item__overlay) {
  background-color: transparent !important;
}

/* Prevent text wrapping in tree items */
.tree-view :deep(.v-treeview-item) {
  white-space: nowrap;

  /* Rows that are not on screen cost nothing.
   *
   * A warehouse can carry a hundred namespaces per page, and each row is a
   * list item, two icons and a button — components the browser lays out and
   * paints whether or not anyone can see them. That bill is not paid once: it
   * is paid again on every style recalculation, which is what opening any menu
   * anywhere on the page triggers.
   *
   * `auto` skips rendering for off-screen rows while keeping them findable —
   * they still participate in find-in-page and in scrolling to an item. The
   * intrinsic size is the row's real height, so the scrollbar does not jump as
   * rows come into view and get measured for the first time. */
  content-visibility: auto;
  contain-intrinsic-size: auto 32px;
}

.tree-view :deep(.v-treeview-item__content) {
  white-space: nowrap;
}

/* Remove all row backgrounds for complete transparency */
.tree-view :deep(.v-treeview-item .v-list-item) {
  background-color: transparent !important;
}

.tree-view :deep(.v-list-item:hover) {
  background-color: rgba(var(--v-theme-primary), 0.1) !important;
}

.tree-view :deep(.v-list-item) {
  min-width: max-content;
  /* Tighter rows so the indent/connector lines read as one continuous tree. */
  min-height: 26px !important;
  padding-top: 0 !important;
  padding-bottom: 0 !important;
}
/* Leaf rows (tables/views) are more compact than container rows (warehouse/namespace). */
.tree-view :deep(.v-list-item:has(.tree-leaf-row)) {
  min-height: 20px !important;
}
.tree-view :deep(.v-list-item__content) {
  padding-top: 0 !important;
  padding-bottom: 0 !important;
}
.tree-view :deep(.v-treeview-item__content),
.tree-view :deep(.v-list-item-title) {
  line-height: 1.2 !important;
}

.tree-view :deep(.v-list-item-title) {
  white-space: nowrap !important;
}

/* Only the pane scrolls. Vuetify clips list items and titles, and any clipping
   box in between would capture the sticky actions instead of the pane. Groups
   are left alone: they do not clip, except while the expand transition sets
   overflow inline, and overriding that lets children spill mid-animation. */
.tree-view,
.tree-view :deep(.v-list-item),
.tree-view :deep(.v-list-item__content),
.tree-view :deep(.v-list-item-title) {
  overflow: visible !important;
}

/* macOS hides overlay scrollbars, so a long name gave no hint it could scroll. */
.tree-scroller::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tree-scroller::-webkit-scrollbar-thumb {
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.25);
}

/* The expand toggle is a text v-btn and keeps focus after a click, which left a
   grey disc on the last caret touched. The chevron is sized to the 13px labels;
   at the default 24px it outweighed them. */
.tree-view :deep(.v-list-item-action .v-btn .v-btn__overlay) {
  opacity: 0 !important;
}
.tree-view :deep(.v-list-item-action .v-btn .v-icon) {
  font-size: 16px;
}

.tree-item-actions {
  position: sticky;
  right: 0;
  display: inline-flex;
  flex-shrink: 0;
  margin-left: auto;
  opacity: 0;
  transition: opacity 0.2s ease;
  /* Covers the name it floats over; the second layer repeats the row's hover tint. */
  background:
    linear-gradient(rgba(var(--v-theme-primary), 0.1), rgba(var(--v-theme-primary), 0.1)),
    rgb(var(--v-theme-surface));
}
.tree-item-container:hover .tree-item-actions {
  opacity: 1;
}

.tree-item-status {
  font-style: italic;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tree-item-status:hover {
  text-decoration: none;
}
.tree-item-retry {
  margin-left: 8px;
  font-style: normal;
  color: rgb(var(--v-theme-primary));
}

/* 14px like the warehouse rows: at 16px "All warehouses" did not fit beside
   the two buttons at a typical sidebar width. */
.tree-picker :deep(.v-field) {
  font-size: 0.875rem;
}

.tree-item-container {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.tree-item-title {
  user-select: none;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
  font-size: 0.8125rem;
}

.tree-item-title--warehouse {
  font-size: 0.875rem;
}

.tree-item-title:hover {
  text-decoration: underline;
}

.tree-item-action-btn {
  flex-shrink: 0;
}

.compact-menu :deep(.v-list-item) {
  min-height: 28px !important;
  padding-top: 2px !important;
  padding-bottom: 2px !important;
}

.compact-menu :deep(.v-list-item-title) {
  font-size: 0.75rem !important;
  line-height: 1.2 !important;
}

/* Same size as the warehouse picker above it, so the column reads as one set of fields. */
.tree-search :deep(.v-field) {
  font-size: 0.875rem;
}

.tree-search__key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.2);
  border-radius: 4px;
  font-family: inherit;
  font-size: 0.6875rem;
  line-height: 1;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.tree-search__hint {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

/* The tree's place in the column: the rest of the height, one scroll. */
.tree-search__results {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 4px;
}

.tree-search__summary {
  padding: 6px 12px 4px;
  font-size: 0.6875rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.tree-search__group {
  padding: 6px 12px 2px;
  font-size: 0.6875rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.tree-search__note {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.tree-search__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  cursor: pointer;
  min-width: 0;
}

.tree-search__row--active {
  background: rgba(var(--v-theme-primary), 0.1);
}

/* An answer for the previous text, kept while the next one loads. */
.tree-search__row--stale {
  opacity: 0.6;
}

.tree-search__icon {
  flex: 0 0 auto;
}

.tree-search__text {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.25;
}

.tree-search__name {
  font-size: 0.8125rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tree-search__score {
  flex: 0 0 auto;
  font-size: 0.6875rem;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.tree-search__name strong {
  font-weight: 600;
}

.tree-search__ns {
  font-size: 0.6875rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>

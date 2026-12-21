import { ref, reactive, computed, watch } from 'vue';
// Utilities
import { defineStore } from 'pinia';
import { migrateLegacySqlTabs } from './legacyStorage';
import { Project, SnackbarMsg } from '@/common/interfaces';
import { Type } from '@/common/enums';
import type { PinnedObject } from '@/composables/usePinnedObjects';
import { ServerInfo as GenServerInfo } from '@/gen//management/types.gen';

/**
 * `/info` as this console reads it. `single-project` (lakekeeper#2391) is
 * declared here until the generated client is regenerated from a spec that
 * carries it; older servers omit it, which reads as multi-project.
 */
export type ServerInfo = GenServerInfo & { 'single-project'?: boolean };

// SQL Tab interface
export interface SqlTab {
  id: string;
  name: string;
  content: string;
  createdAt: number;
  /** Pinned tabs sit together on the left and have no close button. */
  pinned?: boolean;
}

// Warehouse SQL data structure
export interface WarehouseSqlData {
  activeTabId: string;
  tabs: SqlTab[];
}

// Offline reason captured by router guard
export interface OfflineReason {
  statusCode: number;
  message: string;
  timestamp: number;
}

// Cedar Policy Builder draft state
export interface PolicyBuilderState {
  effect: 'permit' | 'forbid';
  principalOp: 'any' | '==' | 'in' | 'is';
  principalType: string | null;
  principalId: string | null;
  actionOp: 'any' | '==' | 'in';
  actionNames: string[];
  resourceOp: 'any' | '==' | 'in' | 'is';
  resourceType: string | null;
  resourceId: string | null;
  conditionKind: 'when' | 'unless' | null;
  conditionBody: string;
  annotationId: string;
  annotationMessage: string;
}

export const useVisualStore = defineStore(
  'visual',
  () => {
    const currentUrl = ref('');
    const showAppOrNavBar = ref(true);

    // Initialize theme based on system preferences
    const getSystemTheme = () => {
      if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: light)').matches;
      }
      return true; // Default to light if unable to detect
    };

    const themeLight = ref(getSystemTheme());
    const navBarShow = ref(false); // Left nav starts collapsed (rail) by default
    const whId = ref('');
    const wahrehouseName = ref('');
    const namespacePath = ref('');
    const savedSqlQuery = ref(''); // Store last SQL query (deprecated - use warehouseSqlData)
    const isNavigationCollapsed = ref(false); // Navigation tree collapsed state
    const dismissSearchOnClick = ref(false); // SQL tree: auto-dismiss search results on click
    // Pinned objects, shared by the warehouse tree and the SQL tree, per
    // browser. Keyed by project, so one list serves every project without
    // mixing them. Shape: `PinnedObject` in composables/usePinnedObjects.ts.
    const pinnedObjects = ref<PinnedObject[]>([]);
    const pinnedCollapsed = ref(false); // Pinned section folded
    const tagFilterPanelOpen = ref(false); // Governance tags: filter rail open (persisted, closed by default)
    const tagsRefresh = ref(0); // Governance tags: bumped after a tag change so read-only chip displays reload
    function bumpTagsRefresh() {
      tagsRefresh.value++;
    }

    // Bumped to ask the warehouse navigation tree to unfold and focus its
    // search (the magnifier beside a folded tree's toggle). Only changes count.
    const treeSearchFocusRequest = ref(0);

    // Requested tab for namespace detail page (set by navigation tree context menu)
    const requestedNamespaceTab = ref<string | null>(null);

    // Asks the warehouse header to open Warehouse settings, pointing at one
    // control — set by a details chip that shows what that control changes.
    const requestedWarehouseSettings = ref<{ warehouseId: string; focus: 'soft-deletion' } | null>(
      null,
    );

    // Offline reason captured by router guard when server is unreachable
    const offlineReason = ref<OfflineReason | null>(null);

    // Cedar Policy Builder & Editor state
    const policyBuilderDraft = ref<PolicyBuilderState>({
      effect: 'permit',
      principalOp: 'any',
      principalType: null,
      principalId: null,
      actionOp: 'any',
      actionNames: [],
      resourceOp: 'any',
      resourceType: null,
      resourceId: null,
      conditionKind: null,
      conditionBody: '',
      annotationId: '',
      annotationMessage: '',
    });
    const policyEditorText = ref('');

    // Warehouse navigation tree state
    // Key: projectId, Value: { openedItems, treeItems }
    /**
     * Per-tree expansion state. Only the opened node ids are kept: the nodes
     * themselves are re-fetched on mount, which is one request the tree was
     * making anyway to validate the cache. Persisting the loaded tree instead
     * meant serialising every warehouse, namespace and table into
     * localStorage on each expand — megabytes of synchronous JSON on the main
     * thread once an instance has a few hundred warehouses, and close enough
     * to the ~5MB quota to start throwing.
     */
    const warehouseTreeState = ref<Record<string, { openedItems: string[] }>>({});

    /**
     * What the grants review pane was showing: the node it had selected and
     * the filters narrowing it.
     *
     * Kept with the object it belongs to. A level key from one resource means
     * nothing in another's chain, and a privilege filter that made sense for a
     * warehouse may name nothing under a tag — so this is restored only on the
     * object it was saved for, and everywhere else the pane opens on its own
     * defaults.
     */
    const grantsReviewSelection = ref<{
      resource: string;
      level: string;
      filtersOpen: boolean;
      principalKind: 'any' | 'user' | 'role';
      principal: { id: string; title: string } | null;
      privilege: string[];
      resourceType: string[];
      includeSoftDeleted: boolean;
      createdBefore: string | null;
    } | null>(null);

    /**
     * What the grants explorer was looking at.
     *
     * Persisted rather than left to the URL alone: the Governance page rewrites
     * its own query when the tab settles, and two `router.replace` calls racing
     * on one reload is exactly how a selection goes missing. The query still
     * carries it for sharing; this is what survives.
     */
    const grantsExplorerSelection = ref<{
      scope: string;
      type?: string;
      warehouseId?: string;
      id?: string;
      name?: string;
      namespacePath?: string;
      tagId?: string;
      principalKind?: string;
      principalId?: string;
      principalTitle?: string;
    } | null>(null);

    // Signal to tell WarehousesNavigationTree to reload a specific node
    // Incremented counter + context so watchers fire on every signal
    const navTreeRefreshSignal = ref<{
      counter: number;
      warehouseId: string;
      namespaceId?: string; // dot-separated path of the parent namespace whose children changed
    }>({ counter: 0, warehouseId: '' });

    function refreshNavTree(warehouseId: string, namespaceId?: string) {
      navTreeRefreshSignal.value = {
        counter: navTreeRefreshSignal.value.counter + 1,
        warehouseId,
        namespaceId,
      };
    }

    // A warehouse's settings were saved: views holding their own copy re-read it.
    const warehouseChangedSignal = ref<{ counter: number; warehouseId: string }>({
      counter: 0,
      warehouseId: '',
    });

    function warehouseChanged(warehouseId: string) {
      warehouseChangedSignal.value = {
        counter: warehouseChangedSignal.value.counter + 1,
        warehouseId,
      };
    }

    // Signal to tell WarehousesNavigationTree to reload the full warehouse list
    const warehouseListRefreshSignal = ref(0);

    function refreshWarehouseList() {
      warehouseListRefreshSignal.value++;
    }

    // Multi-tab SQL editor state - warehouse-specific
    // Key: warehouseId, Value: { activeTabId, tabs[] }
    const warehouseSqlData = ref<Record<string, WarehouseSqlData>>({});

    // Storage stats cache for datasets
    // Key: `${warehouseId}::${namespaceId}::${tableName}`
    const datasetStats = ref<Record<string, { fileCount: number; totalBytes: number }>>({});

    const serverInfo = reactive<ServerInfo>({
      version: '0.0.0',
      'lakekeeper-version': '0.0.0',
      bootstrapped: true,
      'server-id': '00000000-0000-0000-0000-000000000000',
      'default-project-id': '00000000-0000-0000-0000-000000000000',
      'single-project': false,
      'authz-backend': 'allow-all', // Will be updated from server
      'aws-system-identities-enabled': false,
      'azure-system-identities-enabled': false,
      'gcp-system-identities-enabled': false,
      // Role provider namespaces whose roles are maintained by sync. Empty
      // until `/info` answers, and empty on OSS, which ships no providers.
      'managed-role-providers': [],
      'license-status': {
        valid: false,
        'license-type': '',
        'license-id': null,
        expiration: null,
        error: null,
        audience: null,
        customer: null,
        issuer: null,
      },
      queues: [],
    });

    // No name, not a placeholder name: every surface that shows the selection
    // falls back to its own wording when the name is empty, and a literal
    // 'none' defeats that — the app bar printed it as if it were a project.
    const projectSelected = reactive<Project>({
      'project-id': '',
      'project-name': '',
    });

    const snackbarMsg = reactive<SnackbarMsg>({
      text: '',
      ttl: 0,
      ts: 0,
      type: Type.ERROR,
    });

    const projectList = reactive<Project[]>([]);

    function getTheme(): string {
      return themeLight.value ? 'light' : 'dark';
    }

    function toggleThemeLight() {
      themeLight.value = !themeLight.value;
    }

    function navBarSwitch() {
      navBarShow.value = !navBarShow.value;
    }

    function setServerInfo(serverInfoInput: ServerInfo) {
      // Use the authz-backend from the server directly. `single-project` is
      // optional and the store is persisted: a server switched back to
      // multi-project may omit it, which must not leave a stale `true`.
      Object.assign(serverInfo, { 'single-project': false }, serverInfoInput);
    }

    function setOfflineReason(reason: OfflineReason) {
      offlineReason.value = reason;
    }

    function clearOfflineReason() {
      offlineReason.value = null;
    }

    function getServerInfo() {
      return serverInfo;
    }

    /**
     * The server runs one project per instance (`LAKEKEEPER__SINGLE_PROJECT`).
     * Taken from each `/info` answer (see `setServerInfo`): the server can be
     * switched back, and the UI then offers projects again.
     */
    const isSingleProject = computed(() => serverInfo['single-project'] === true);

    // On a single-project server the default project is the only one the UI
    // works in. Other projects can still exist (created before the switch),
    // and a persisted selection or the list's first entry may name one of
    // them. Pinning here, synchronously, catches every path that writes the
    // selection, before any request carries the wrong `x-project-id`.
    //
    // Writers assign id and name one after the other (`Object.assign`), so
    // the id is put back before the foreign name lands; `restoreName` puts the
    // name back too, for the rest of that synchronous write only.
    let restoreName: string | null = null;
    watch(
      [
        isSingleProject,
        () => serverInfo['default-project-id'],
        () => projectSelected['project-id'],
        () => projectList.length,
      ],
      () => {
        const defaultId = serverInfo['default-project-id'];
        if (!isSingleProject.value || !defaultId) return;
        const name = projectList.find((p) => p['project-id'] === defaultId)?.['project-name'];
        if (projectSelected['project-id'] !== defaultId) {
          const pinnedName = name ?? '';
          Object.assign(projectSelected, { 'project-id': defaultId, 'project-name': pinnedName });
          restoreName = pinnedName;
          queueMicrotask(() => (restoreName = null));
        } else if (name && projectSelected['project-name'] !== name) {
          if (restoreName !== null) restoreName = name;
          projectSelected['project-name'] = name;
        }
      },
      { flush: 'sync', immediate: true },
    );
    watch(
      () => projectSelected['project-name'],
      (written) => {
        if (restoreName !== null && written !== restoreName) {
          projectSelected['project-name'] = restoreName;
        }
      },
      { flush: 'sync' },
    );

    function setProjectSelected(p: Project) {
      Object.assign(projectSelected, p);
    }

    function setProjectList(p: Project[]) {
      Object.assign(projectList, p);
    }

    function setSnackbarMsg(msg: SnackbarMsg) {
      Object.assign(snackbarMsg, msg);

      // Note: Notifications are now primarily captured from functions.ts
      // This snackbar integration is kept for legacy compatibility but may capture duplicates
      // Consider disabling this if all notifications should come from function interceptor only
    }

    function getSnackbarMsg() {
      return snackbarMsg;
    }

    function setSavedSqlQuery(query: string) {
      savedSqlQuery.value = query;
    }

    function getSavedSqlQuery() {
      return savedSqlQuery.value;
    }

    // SQL Tabs Management - Warehouse-specific
    function generateTabName(timestamp: number): string {
      const date = new Date(timestamp);
      const year = date.getFullYear();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const day = date.getDate().toString().padStart(2, '0');
      const hours = date.getHours().toString().padStart(2, '0');
      const minutes = date.getMinutes().toString().padStart(2, '0');
      const seconds = date.getSeconds().toString().padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    }

    function createSqlTab(warehouseId: string, content: string = ''): SqlTab {
      const timestamp = Date.now();
      const id = `tab-${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
      const name = generateTabName(timestamp);

      const newTab: SqlTab = {
        id,
        name,
        content,
        createdAt: timestamp,
      };

      // Initialize warehouse data if it doesn't exist
      if (!warehouseSqlData.value[warehouseId]) {
        warehouseSqlData.value[warehouseId] = {
          activeTabId: '',
          tabs: [],
        };
      }

      warehouseSqlData.value[warehouseId].tabs.push(newTab);
      warehouseSqlData.value[warehouseId].activeTabId = id;

      return newTab;
    }

    function addSqlTab(warehouseId: string): SqlTab {
      return createSqlTab(warehouseId, '');
    }

    function removeSqlTab(warehouseId: string, tabId: string) {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return;

      const index = data.tabs.findIndex((tab: SqlTab) => tab.id === tabId);
      if (index === -1) return;

      data.tabs.splice(index, 1);

      // If we removed the active tab, switch to another tab
      if (data.activeTabId === tabId) {
        if (data.tabs.length > 0) {
          // Switch to the previous tab, or the first one if we removed the first tab
          const newIndex = Math.max(0, index - 1);
          data.activeTabId = data.tabs[newIndex].id;
        } else {
          // No tabs left, create a new one
          createSqlTab(warehouseId, '');
        }
      }
    }

    function updateSqlTabContent(warehouseId: string, tabId: string, content: string) {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return;

      const tab = data.tabs.find((t: SqlTab) => t.id === tabId);
      if (tab) {
        tab.content = content;
      }
    }

    function renameSqlTab(warehouseId: string, tabId: string, newName: string) {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return;

      const tab = data.tabs.find((t: SqlTab) => t.id === tabId);
      if (tab && newName.trim()) {
        tab.name = newName.trim();
      }
    }

    /** Where the unpinned tabs start: pinned tabs are always the first ones. */
    function pinnedCount(tabs: SqlTab[]): number {
      return tabs.filter((t) => t.pinned).length;
    }

    /**
     * Pin or unpin a tab. A pinned tab goes to the end of the pinned group, an
     * unpinned one to the start of the others, so pinned tabs stay together.
     */
    function setSqlTabPinned(warehouseId: string, tabId: string, pinned: boolean) {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return;
      const from = data.tabs.findIndex((t: SqlTab) => t.id === tabId);
      if (from === -1 || !!data.tabs[from].pinned === pinned) return;
      const [tab] = data.tabs.splice(from, 1);
      const to = pinnedCount(data.tabs);
      tab.pinned = pinned || undefined;
      data.tabs.splice(to, 0, tab);
    }

    /**
     * Move a tab to another position, kept within its own group: a pinned tab
     * moves among the pinned ones, any other among the rest.
     */
    function moveSqlTab(warehouseId: string, tabId: string, toIndex: number) {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return;
      const from = data.tabs.findIndex((t: SqlTab) => t.id === tabId);
      if (from === -1) return;
      const pinned = pinnedCount(data.tabs);
      const [lo, hi] = data.tabs[from].pinned ? [0, pinned - 1] : [pinned, data.tabs.length - 1];
      const to = Math.min(hi, Math.max(lo, toIndex));
      if (to === from) return;
      const [tab] = data.tabs.splice(from, 1);
      data.tabs.splice(to, 0, tab);
    }

    function setActiveSqlTab(warehouseId: string, tabId: string) {
      const data = warehouseSqlData.value[warehouseId];
      if (data && data.tabs.find((t: SqlTab) => t.id === tabId)) {
        data.activeTabId = tabId;
      }
    }

    function getActiveSqlTab(warehouseId: string): SqlTab | undefined {
      const data = warehouseSqlData.value[warehouseId];
      if (!data) return undefined;

      return data.tabs.find((t: SqlTab) => t.id === data.activeTabId);
    }

    function getSqlTabs(warehouseId: string): SqlTab[] {
      return warehouseSqlData.value[warehouseId]?.tabs || [];
    }

    // Usage Datum form state (persisted)
    const usageDatumDate = ref('');
    const usageDatumCreator = ref('');
    const usageDatumRowData = ref<Record<string, { volumeGb: string; comments: string }>>({});

    function setUsageDatumRow(bucketPrefix: string, volumeGb: string, comments: string) {
      usageDatumRowData.value[bucketPrefix] = { volumeGb, comments };
    }

    function getUsageDatumRow(bucketPrefix: string) {
      return usageDatumRowData.value[bucketPrefix] ?? null;
    }

    function setDatasetStats(
      warehouseId: string,
      namespaceId: string,
      tableName: string,
      stats: { fileCount: number; totalBytes: number },
    ) {
      datasetStats.value[`${warehouseId}::${namespaceId}::${tableName}`] = stats;
    }

    function getDatasetStats(
      warehouseId: string,
      namespaceId: string,
      tableName: string,
    ): { fileCount: number; totalBytes: number } | null {
      return datasetStats.value[`${warehouseId}::${namespaceId}::${tableName}`] ?? null;
    }

    // Cedar Policy Builder actions
    function setPolicyBuilderDraft(draft: PolicyBuilderState) {
      policyBuilderDraft.value = { ...draft };
    }

    function resetPolicyBuilderDraft() {
      policyBuilderDraft.value = {
        effect: 'permit',
        principalOp: 'any',
        principalType: null,
        principalId: null,
        actionOp: 'any',
        actionNames: [],
        resourceOp: 'any',
        resourceType: null,
        resourceId: null,
        conditionKind: null,
        conditionBody: '',
        annotationId: '',
        annotationMessage: '',
      };
    }

    function setPolicyEditorText(text: string) {
      policyEditorText.value = text;
    }

    function initializeSqlTabs(warehouseId: string) {
      // Initialize warehouse data if it doesn't exist
      if (!warehouseSqlData.value[warehouseId]) {
        warehouseSqlData.value[warehouseId] = {
          activeTabId: '',
          tabs: [],
        };
      }

      // Create first tab if none exist for this warehouse
      if (warehouseSqlData.value[warehouseId].tabs.length === 0) {
        // Migrate old savedSqlQuery if it exists (only for first initialization)
        const initialContent = savedSqlQuery.value || '';
        createSqlTab(warehouseId, initialContent);
      }
    }

    return {
      currentUrl,
      showAppOrNavBar,
      whId,
      wahrehouseName,
      namespacePath,
      themeLight,
      navBarShow,
      savedSqlQuery,
      warehouseSqlData,
      isNavigationCollapsed,
      dismissSearchOnClick,
      pinnedObjects,
      pinnedCollapsed,
      tagFilterPanelOpen,
      tagsRefresh,
      bumpTagsRefresh,
      requestedNamespaceTab,
      requestedWarehouseSettings,
      treeSearchFocusRequest,
      warehouseTreeState,
      grantsExplorerSelection,
      grantsReviewSelection,
      navTreeRefreshSignal,
      refreshNavTree,
      warehouseListRefreshSignal,
      refreshWarehouseList,
      warehouseChangedSignal,
      warehouseChanged,
      offlineReason,
      setOfflineReason,
      clearOfflineReason,
      policyBuilderDraft,
      policyEditorText,
      projectList,
      projectSelected,
      snackbarMsg,
      getTheme,
      toggleThemeLight,
      setProjectList,
      navBarSwitch,
      setServerInfo,
      getServerInfo,
      isSingleProject,
      setSnackbarMsg,
      getSnackbarMsg,
      setProjectSelected,
      setSavedSqlQuery,
      getSavedSqlQuery,
      // Dataset storage stats cache
      setDatasetStats,
      getDatasetStats,
      // Usage Datum
      usageDatumDate,
      usageDatumCreator,
      usageDatumRowData,
      setUsageDatumRow,
      getUsageDatumRow,
      // Cedar Policy Builder
      setPolicyBuilderDraft,
      resetPolicyBuilderDraft,
      setPolicyEditorText,
      // SQL Tabs
      addSqlTab,
      removeSqlTab,
      updateSqlTabContent,
      renameSqlTab,
      setActiveSqlTab,
      getActiveSqlTab,
      getSqlTabs,
      setSqlTabPinned,
      moveSqlTab,
      initializeSqlTabs,
    };
  },
  {
    persistedState: {
      key: 'visual',
      persist: true,
      /**
       * Drops the tree payload older builds persisted next to the opened ids.
       * Without this, a key for a project nobody opens again keeps its
       * serialised nodes forever — the very localStorage weight
       * `warehouseTreeState` was narrowed to avoid.
       */
      migrate: (state: any) => {
        // Older builds persisted the placeholder name next to an empty id; it
        // would otherwise outlive this release as a project called 'none'.
        const selected = state?.projectSelected;
        if (selected && !selected['project-id']) selected['project-name'] = '';

        // Pins started out LoQE-only (the SQL page's old name) under these names; both trees share them now.
        if (state && Array.isArray(state.loqePinnedObjects)) {
          if (!Array.isArray(state.pinnedObjects)) state.pinnedObjects = state.loqePinnedObjects;
          if (typeof state.loqePinnedCollapsed === 'boolean')
            state.pinnedCollapsed ??= state.loqePinnedCollapsed;
          delete state.loqePinnedObjects;
          delete state.loqePinnedCollapsed;
        }

        // The SQL page's tabs, kept under its old name (LoQE) by older builds.
        // TODO(remove with Lakekeeper 0.17): LoQE → SQL migration.
        migrateLegacySqlTabs(state, '__sql__');

        const trees = state?.warehouseTreeState;
        if (trees && typeof trees === 'object') {
          for (const key of Object.keys(trees)) {
            const opened = trees[key]?.openedItems;
            trees[key] = { openedItems: Array.isArray(opened) ? opened : [] };
          }
        }
        return state;
      },
    },
  },
);

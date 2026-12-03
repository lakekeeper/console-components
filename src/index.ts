import type { App, Plugin } from 'vue';

// Import core working components
import AppFooter from './components/AppFooter.vue';
import PermissionManager from './components/PermissionManager.vue';
import PermissionAssignDialog from './components/PermissionAssignDialog.vue';
import UserRenameDialog from './components/UserRenameDialog.vue';
import ProjectDialog from './components/ProjectDialog.vue';
import ProjectManager from './components/ProjectManager.vue';
import ProjectsView from './components/ProjectsView.vue';
import ProjectDetail from './components/ProjectDetail.vue';
import ProjectStatistics from './components/ProjectStatistics.vue';
import NamespaceAddDialog from './components/NamespaceAddDialog.vue';
import RoleDialog from './components/RoleDialog.vue';
import RoleManager from './components/RoleManager.vue';
import TagDefinitionManager from './components/TagDefinitionManager.vue';
import PermissionExplorer from './components/PermissionExplorer.vue';
import GrantsPanel from './components/GrantsPanel.vue';
import GrantPrivilegeReference from './components/GrantPrivilegeReference.vue';
import PrincipalGrantsPanel from './components/PrincipalGrantsPanel.vue';
import GrantAssignDialog from './components/GrantAssignDialog.vue';
import EntityGrantsTab from './components/EntityGrantsTab.vue';
import GrantsDialog from './components/GrantsDialog.vue';
import GrantsReviewPanel from './components/GrantsReviewPanel.vue';
import GrantsExplorer from './components/GrantsExplorer.vue';
import TagDefinitionDialog from './components/TagDefinitionDialog.vue';
import TagAttachmentsPanel from './components/TagAttachmentsPanel.vue';
import TagPermissionsPanel from './components/TagPermissionsPanel.vue';
import TagDetail from './components/TagDetail.vue';
import EntityTagsChips from './components/EntityTagsChips.vue';
import EntitySettingsDialog from './components/EntitySettingsDialog.vue';
import TagPickerList from './components/TagPickerList.vue';
import TagChip from './components/TagChip.vue';
import TagAddMenu from './components/TagAddMenu.vue';
import RoleMembers from './components/RoleMembers.vue';
import RoleOwners from './components/RoleOwners.vue';
import RoleDetail from './components/RoleDetail.vue';
import RoleOverviewEdit from './components/RoleOverviewEdit.vue';
import RoleProviderChip from './components/RoleProviderChip.vue';
import ProjectNameAddOrEditDialog from './components/ProjectNameAddOrEditDialog.vue';
import AuthenticationDisabledWarningBanner from './components/AuthenticationDisabledWarningBanner.vue';
import WarehousePicker from './components/WarehousePicker.vue';
import WarehouseRenameDialog from './components/WarehouseRenameDialog.vue';
import WarehouseActionsMenu from './components/WarehouseActionsMenu.vue';
import WarehouseAddDialog from './components/WarehouseAddDialog.vue';
import WarehouseStorageFormS3 from './components/WarehouseStorageFormS3.vue';
import WarehouseStorageFormAzure from './components/WarehouseStorageFormAzure.vue';
import WarehouseStorageFormOneLake from './components/WarehouseStorageFormOneLake.vue';
import WarehouseStorageFormStackit from './components/WarehouseStorageFormStackit.vue';
import WarehouseStorageFormGCS from './components/WarehouseStorageFormGCS.vue';
import WarehouseStorageJSON from './components/WarehouseStorageJSON.vue';
import WarehouseValidationReport from './components/WarehouseValidationReport.vue';
import DeleteConfirmDialog from './components/DeleteConfirmDialog.vue';
import CopyableName from './components/CopyableName.vue';
import WarehouseDetails from './components/WarehouseDetails.vue';
import TaskManager from './components/TaskManager.vue';
import TaskDetails from './components/TaskDetails.vue';
import WarehouseManager from './components/WarehouseManager.vue';
import EntityIdentityRow from './components/EntityIdentityRow.vue';
import WarehouseHeader from './components/WarehouseHeader.vue';
import WarehouseStatistics from './components/WarehouseStatistics.vue';
import HomeStatistics from './components/HomeStatistics.vue';
import NamespaceContents from './components/NamespaceContents.vue';
import DetailsSidePanel from './components/DetailsSidePanel.vue';
import NamespaceHeader from './components/NamespaceHeader.vue';
import NamespaceDetails from './components/NamespaceDetails.vue';
import NamespaceActionsMenu from './components/NamespaceActionsMenu.vue';
import NamespacePropertiesDialog from './components/NamespacePropertiesDialog.vue';
import MoveNamespaceDialog from './components/MoveNamespaceDialog.vue';
import MoveTabularDialog from './components/MoveTabularDialog.vue';
import TableHeader from './components/TableHeader.vue';
import TableSchema from './components/TableSchema.vue';
import TableActionsMenu from './components/TableActionsMenu.vue';
import GenericTableHeader from './components/GenericTableHeader.vue';
import GenericTableOverview from './components/GenericTableOverview.vue';
import LakeBIObjectPane from './components/LakeBIObjectPane.vue';
import SqlEditor from './components/SqlEditor.vue';
import TableDetails from './components/TableDetails.vue';
import TableHealth from './components/TableHealth.vue';
import TableHealthActions from './components/TableHealthActions.vue';
import TableColumnProfiler from './components/TableColumnProfiler.vue';
import TableVersioningVisualization from './components/TableVersioningVisualization.vue';
import TableSnapshotDetails from './components/TableSnapshotDetails.vue';
import SnapshotCompare from './components/SnapshotCompare.vue';
import TableOverview from './components/TableOverview.vue';
import TableRaw from './components/TableRaw.vue';
import TableVersioning from './components/TableVersioning.vue';
import TablePreview from './components/TablePreview.vue';
import TableCreate from './components/TableCreate.vue';
import TableRegister from './components/TableRegister.vue';
import WarehousesNavigationTree from './components/WarehousesNavigationTree.vue';
import LoQEExplorer from './components/LoQEExplorer.vue';
import ViewHeader from './components/ViewHeader.vue';
import ViewActionsMenu from './components/ViewActionsMenu.vue';
import GenericTableActionsMenu from './components/GenericTableActionsMenu.vue';
import StorageExplorer from './components/StorageExplorer.vue';
import StorageNavigationTree from './components/StorageNavigationTree.vue';
import DatasetCreate from './components/DatasetCreate.vue';
import DatasetDetail from './components/DatasetDetail.vue';
import ViewHistoryTab from './components/ViewHistoryTab.vue';
import ViewOverview from './components/ViewOverview.vue';
import ViewRaw from './components/ViewRaw.vue';
import ViewHistory from './components/ViewHistory.vue';
import ViewDetails from './components/ViewDetails.vue';

// Import navigation components
import AppBar from './components/AppBar.vue';

// Import utility components
import WarningBanner from './components/WarningBanner.vue';
import SnackbarMessage from './components/SnackbarMessage.vue';
import BreadcrumbsFromUrl from './components/BreadcrumbsFromUrl.vue';
import DateTimePicker from './components/DateTimePicker.vue';
import StyleGuide from './components/StyleGuide.vue';
import DeleteDialog from './components/DeleteDialog.vue';
import EntityPropertiesPanel from './components/EntityPropertiesPanel.vue';
import TaskConfigDialog from './components/TaskConfigDialog.vue';
import ServerOverview from './components/ServerOverview.vue';
import SupportBundleDialog from './components/SupportBundleDialog.vue';
import UsageDatumDialog from './components/UsageDatumDialog.vue';
import FeedbackDialog from './components/FeedbackDialog.vue';
import ContactVakamoDialog from './components/ContactVakamoDialog.vue';
import PlusFeatureDialog from './components/PlusFeatureDialog.vue';
import UserManager from './components/UserManager.vue';
import StatisticsDialog from './components/StatisticsDialog.vue';
import StatisticsProject from './components/StatisticsProject.vue';
import StackedAreaChart from './components/StackedAreaChart.vue';
import ComputeConnectDialog from './components/ComputeConnectDialog.vue';
import ComputeConnectPanel from './components/ComputeConnectPanel.vue';
import NotificationButton from './components/NotificationButton.vue';
import NotificationPanel from './components/NotificationPanel.vue';
import ReportBuilderPanel from './components/ReportBuilderPanel.vue';

// Export individual components
export {
  AppFooter,
  PermissionManager,
  PermissionAssignDialog,
  UserRenameDialog,
  ProjectDialog,
  NamespaceAddDialog,
  RoleDialog,
  RoleManager,
  TagDefinitionManager,
  PermissionExplorer,
  GrantsPanel,
  GrantPrivilegeReference,
  PrincipalGrantsPanel,
  GrantAssignDialog,
  EntityGrantsTab,
  GrantsDialog,
  GrantsReviewPanel,
  GrantsExplorer,
  TagDefinitionDialog,
  TagAttachmentsPanel,
  TagPermissionsPanel,
  TagDetail,
  EntityTagsChips,
  EntitySettingsDialog,
  TagPickerList,
  TagChip,
  TagAddMenu,
  RoleMembers,
  RoleOwners,
  RoleDetail,
  RoleOverviewEdit,
  RoleProviderChip,
  AppBar,
  WarningBanner,
  SnackbarMessage,
  BreadcrumbsFromUrl,
  DateTimePicker,
  StyleGuide,
  DeleteDialog,
  EntityPropertiesPanel,
  TaskConfigDialog,
  ServerOverview,
  SupportBundleDialog,
  UsageDatumDialog,
  FeedbackDialog,
  ContactVakamoDialog,
  PlusFeatureDialog,
  UserManager,
  ProjectNameAddOrEditDialog,
  AuthenticationDisabledWarningBanner,
  WarehousePicker,
  WarehouseRenameDialog,
  WarehouseActionsMenu,
  WarehouseAddDialog,
  WarehouseStorageFormS3,
  WarehouseStorageFormAzure,
  WarehouseStorageFormOneLake,
  WarehouseStorageFormStackit,
  WarehouseStorageFormGCS,
  WarehouseStorageJSON,
  WarehouseValidationReport,
  DeleteConfirmDialog,
  CopyableName,
  StatisticsDialog,
  StatisticsProject,
  StackedAreaChart,
  ComputeConnectDialog,
  ComputeConnectPanel,
  ProjectManager,
  ProjectsView,
  ProjectDetail,
  ProjectStatistics,
  WarehouseDetails,
  TaskManager,
  TaskDetails,
  WarehouseManager,
  EntityIdentityRow,
  WarehouseHeader,
  WarehouseStatistics,
  HomeStatistics,
  NamespaceContents,
  DetailsSidePanel,
  NamespaceHeader,
  NamespaceDetails,
  NamespaceActionsMenu,
  MoveNamespaceDialog,
  MoveTabularDialog,
  NamespacePropertiesDialog,
  TableHeader,
  TableSchema,
  TableActionsMenu,
  GenericTableHeader,
  GenericTableOverview,
  LakeBIObjectPane,
  SqlEditor,
  TableDetails,
  TableHealth,
  TableHealthActions,
  TableColumnProfiler,
  TableVersioningVisualization,
  TableSnapshotDetails,
  SnapshotCompare,
  TableOverview,
  TableRaw,
  TableVersioning,
  TablePreview,
  TableCreate,
  TableRegister,
  ViewHeader,
  ViewActionsMenu,
  GenericTableActionsMenu,
  StorageExplorer,
  ViewHistoryTab,
  ViewOverview,
  ViewRaw,
  ViewHistory,
  ViewDetails,
  NotificationButton,
  NotificationPanel,
  WarehousesNavigationTree,
  StorageNavigationTree,
  DatasetCreate,
  DatasetDetail,
  LoQEExplorer,
  ReportBuilderPanel,
};

// Export composables
// Catalog Permissions (operational actions)
export {
  useServerPermissions,
  useProjectPermissions,
  useWarehousePermissions,
  useNamespacePermissions,
  useTablePermissions,
  useViewPermissions,
  useGenericTablePermissions,
  useRolePermissions,
  useTagPermissions,
} from './composables/useCatalogPermissions';

// Authorizer Permissions (OpenFGA delegation/grant permissions)
export {
  useServerAuthorizerPermissions,
  useProjectAuthorizerPermissions,
  useWarehouseAuthorizerPermissions,
  useNamespaceAuthorizerPermissions,
  useTableAuthorizerPermissions,
  useViewAuthorizerPermissions,
  useGenericTableAuthorizerPermissions,
  useRoleAuthorizerPermissions, // ← Note: singular "Role", not "Roles"
} from './composables/useAuthorizerPermissions';

// Auth composables
export * from './composables/useAuth';

// Session-wide internet reachability — surfaces gate external links on this so
// air-gapped deployments fall back to offline-safe paths.
export { useConnectivity, type ConnectivityStatus } from './composables/useConnectivity';
export { useMenuBoundary } from './composables/useMenuBoundary';
export { useColumnTags, type ColumnTagField } from './composables/useColumnTags';

// What the configured authorizer lets the console do, beyond per-object rights.
export {
  useRoleLifecycleSupported,
  isExternalRoleBackend,
  EXTERNAL_ROLE_AUTHZ_BACKENDS,
} from './composables/useAuthzCapabilities';

// Who owns a role's membership: the catalog, or a role provider that syncs it
// lazily (so the member list is only who has signed in so far).
export {
  isProviderOwnedRole,
  isMembershipEditableRole,
  useIsSyncManagedRole,
  useRoleOwnership,
  useManagedRoleProviders,
  useRoleProviderStillSynced,
  LOCAL_ROLE_PROVIDER_ID,
  SYSTEM_ROLE_PROVIDER_ID,
} from './composables/useRoleProviders';
export type { RoleOwnership } from './composables/useRoleProviders';

// Extension point: a component the app registers to annotate every grants pane
// with whether grants there take effect. See `common/grantsNotice.ts`.
export { GrantsNoticeKey } from './common/grantsNotice';

// Extension point: a component the app registers as a second pane on every
// container's grants pane, listing what is held beneath it. See
// `common/grantsSubtree.ts`.
export { GrantsSubtreeKey } from './common/grantsSubtree';

// How tall a pane may be where it actually sits — see `common/paneHeight.ts`.
export { measurePaneHeight, usePaneHeight } from './common/paneHeight';
export type {
  SubtreeGrantSource,
  SubtreeGrantPage,
  SubtreeGrantFilter,
} from './common/grantsSubtree';

// Build-time switches for UI on its way in or out.
export { PERMISSIONS_UI_ENABLED } from './common/featureFlags';

// The `UserOrRole` invariant the management schema stopped expressing: read a
// principal with `principalRef`, build one with `toPrincipal`.
export { principalRef, toPrincipal } from './common/principal';
export type { PrincipalRef } from './common/principal';

// Grants [Preview] — the resource-addressed view of the grants API, plus the
// helpers components need to lay a vocabulary out and classify its errors.
export {
  useGrants,
  useGrantsSupported,
  useGrantPrincipalListingSupported,
  resetGrantVocabulary,
  isGrantEnabledBackend,
  GRANT_ENABLED_AUTHZ_BACKENDS,
  supportsPrincipalGrantListing,
  GRANT_PRINCIPAL_LISTING_BACKENDS,
  isGrantListingNotImplemented,
  isMissingGrantPrincipal,
  isAuthorizationBackendUnavailable,
  grantErrorMessage,
  allowsServerGrantToRole,
  keepsOwnGrants,
  OWN_GRANT_STORE_AUTHZ_BACKENDS,
  answerableCatalogActions,
  SUBTREE_GRANT_ACTIONS,
  AUTHORIZER_UNREACHABLE_MESSAGE,
  SERVER_GRANTS_USERS_ONLY,
  principalKey,
  grantKey,
  resourceKey,
  refFromResponse,
  resourceLabel,
  resourceIcon,
  GRANT_APPLY_LIMIT,
  PRIVILEGE_CATEGORY_ORDER,
  RESOURCE_TYPE_ORDER,
  privilegeCategoryRank,
  derivePrivilegeCategory,
  groupPrivileges,
  formatGrantedSummary,
} from './composables/useGrants';

// Export stores
export { useVisualStore, type PolicyBuilderState, type OfflineReason } from './stores/visual';
export { usePermissionStore } from './stores/permissions';
export { useUserStore } from './stores/user';
export { useNotificationStore } from './stores/notifications';
export { useNavigationStore } from './stores/navigation';
export type { NavigationState } from './stores/navigation';
export { useReportsStore } from './stores/reports';
export type { SavedReport, ChartConfig, ChartType } from './stores/reports';

// Export common types and enums
export * from './common/interfaces';
export * from './common/enums';
export * from './common/errorUtils';
export * from './common/lakebiFormats';
export {
  useLakeBIObject,
  LakeBIReadError,
  LakeBISaveConflict,
  LAKEBI_EXT,
  type LakeBIContent,
  type LakeBIVersion,
  type LakeBIPointer,
  type LakeBIReadRefusal,
} from './composables/useLakeBIObject';
export {
  useLakeBIConsole,
  LakeBIAccessDenied,
  type LakeBITabularRef,
  type LakeBIQueryMeta,
} from './composables/useLakeBIConsole';

// Export generated OpenAPI types for permissions
export type {
  // Catalog/Operational Action Types
  LakekeeperServerAction,
  LakekeeperProjectAction,
  LakekeeperWarehouseAction,
  LakekeeperNamespaceAction,
  LakekeeperTableAction,
  LakekeeperViewAction,
  LakekeeperGenericTableAction,
  LakekeeperRoleActionKind,
  LakekeeperUserAction,
  // Authorizer/Delegation Action Types (OpenFGA)
  OpenFgaServerAction,
  OpenFgaProjectAction,
  OpenFgaWarehouseAction,
  OpenFgaNamespaceAction,
  OpenFgaTableAction,
  OpenFgaViewAction,
  OpenFgaGenericTableAction,
  OpenFgaRoleAction,
  // Assignment Types
  ServerAssignment,
  ProjectAssignment,
  WarehouseAssignment,
  NamespaceAssignment,
  TableAssignment,
  ViewAssignment,
  GenericTableAssignment,
  RoleAssignment,
  // Response Types
  GetServerAssignmentsResponse,
  GetProjectAssignmentsResponse,
  GetWarehouseAssignmentsResponse,
  GetNamespaceAssignmentsResponse,
  GetTableAssignmentsResponse,
  GetViewAssignmentsResponse,
  GetGenericTableAssignmentsResponse,
  GetRoleAssignmentsResponse,
  GetProjectResponse,
  GetWarehouseResponse,
  // Entity Types
  Role,
  User,
  ServerInfo,
  WarehouseTaskInfo,
  ProjectTaskInfo,
  TaskStatus,
  // Governance Tags
  TagDefinition,
  TagScope,
  TagValueKind,
  TagSource,
  TargetTag,
  AppliedTag,
  TagAttachment,
  TagAttachmentTarget,
  TagInheritanceSource,
  CreateTagDefinitionRequest,
  UpdateTagDefinitionRequest,
  SetTagRequest,
  ListTagDefinitionsResponse,
  ListTagAttachmentsResponse,
  ListTagsResponse,
} from './gen/management/types.gen';

// Export generic-table data plane types
export type {
  GenericTableData,
  GenericTableIdentifier,
  CreateGenericTableRequest,
  ListGenericTablesResponse,
  LoadGenericTableResponse,
  LoadGenericTableCredentialsResponse,
  RenameGenericTableRequest,
} from './gen/generic-table/types.gen';

// Register all components in an object
const components = {
  AppFooter,
  PermissionManager,
  PermissionAssignDialog,
  UserRenameDialog,
  ProjectDialog,
  NamespaceAddDialog,
  ProjectNameAddOrEditDialog,
  RoleDialog,
  RoleManager,
  TagDefinitionManager,
  PermissionExplorer,
  GrantsPanel,
  GrantPrivilegeReference,
  PrincipalGrantsPanel,
  GrantAssignDialog,
  EntityGrantsTab,
  GrantsDialog,
  GrantsReviewPanel,
  GrantsExplorer,
  TagDefinitionDialog,
  TagAttachmentsPanel,
  TagPermissionsPanel,
  TagDetail,
  EntityTagsChips,
  EntitySettingsDialog,
  TagPickerList,
  TagChip,
  TagAddMenu,
  RoleMembers,
  RoleOwners,
  RoleDetail,
  RoleOverviewEdit,
  RoleProviderChip,
  AppBar,
  WarningBanner,
  SnackbarMessage,
  BreadcrumbsFromUrl,
  DateTimePicker,
  StyleGuide,
  DeleteDialog,
  EntityPropertiesPanel,
  TaskConfigDialog,
  ServerOverview,
  SupportBundleDialog,
  UsageDatumDialog,
  FeedbackDialog,
  ContactVakamoDialog,
  PlusFeatureDialog,
  UserManager,
  AuthenticationDisabledWarningBanner,
  WarehousePicker,
  WarehouseRenameDialog,
  WarehouseActionsMenu,
  WarehouseAddDialog,
  WarehouseStorageFormS3,
  WarehouseStorageFormAzure,
  WarehouseStorageFormOneLake,
  WarehouseStorageFormStackit,
  WarehouseStorageFormGCS,
  WarehouseStorageJSON,
  WarehouseValidationReport,
  DeleteConfirmDialog,
  CopyableName,
  StatisticsDialog,
  StatisticsProject,
  StackedAreaChart,
  ComputeConnectDialog,
  ComputeConnectPanel,
  ProjectManager,
  ProjectsView,
  ProjectDetail,
  ProjectStatistics,
  WarehouseDetails,
  TaskManager,
  TaskDetails,
  WarehouseManager,
  EntityIdentityRow,
  WarehouseHeader,
  WarehouseStatistics,
  HomeStatistics,
  WarehousesNavigationTree,
  NamespaceContents,
  DetailsSidePanel,
  NamespaceHeader,
  NamespaceDetails,
  NamespaceActionsMenu,
  MoveNamespaceDialog,
  MoveTabularDialog,
  NamespacePropertiesDialog,
  TableHeader,
  TableSchema,
  TableActionsMenu,
  GenericTableHeader,
  GenericTableOverview,
  LakeBIObjectPane,
  SqlEditor,
  TableDetails,
  TableHealth,
  TableHealthActions,
  TableColumnProfiler,
  TableVersioningVisualization,
  TableSnapshotDetails,
  SnapshotCompare,
  TableOverview,
  TableRaw,
  TablePreview,
  TableCreate,
  TableRegister,
  TableVersioning,
  ViewHeader,
  ViewActionsMenu,
  GenericTableActionsMenu,
  StorageExplorer,
  ViewHistoryTab,
  ViewOverview,
  ViewRaw,
  ViewHistory,
  ViewDetails,
  NotificationButton,
  NotificationPanel,
  LoQEExplorer,
  ReportBuilderPanel,
  StorageNavigationTree,
  DatasetCreate,
  DatasetDetail,
};

// Create the plugin
const ConsoleComponentsPlugin: Plugin = {
  install(app: App) {
    // Register all components globally
    Object.entries(components).forEach(([name, component]) => {
      app.component(name, component);
    });
  },
};

// Export the plugin as default
export default ConsoleComponentsPlugin;

// Export the plugin with a named export as well
export { ConsoleComponentsPlugin };

// Export functions plugin
export { default as functionsPlugin } from './plugins/functions';
export { useFunctions } from './plugins/functions';

// Export auth factory and types
export { createAuth, type AuthConfig } from './plugins/auth';

// Export vuetify themes (light + dark). myCustomLightTheme kept as a
// backward-compatible alias of lakekeeperLightTheme.
export { lakekeeperLightTheme, lakekeeperDarkTheme, myCustomLightTheme } from './theme';

// Export auth-related page components
export { default as LoginPage } from './components/LoginPage.vue';
export { default as LogoutPage } from './components/LogoutPage.vue';
export { default as CallbackPage } from './components/CallbackPage.vue';
export { default as NoAccessPage } from './components/NoAccessPage.vue';

// Export  settings store
export {
  useDuckDBSettingsStore,
  DUCKDB_DEFAULTS,
  ROW_LIMIT_OPTIONS,
  TIMEOUT_OPTIONS,
  HISTORY_PER_TAB_OPTIONS,
  HISTORY_MAX_OPTIONS,
} from './stores/duckdbSettings';
export type { DuckDBSettings } from './stores/duckdbSettings';
export { default as DuckDBSettingsDialog } from './components/DuckDBSettingsDialog.vue';
export { default as CorsConfigDialog } from './components/CorsConfigDialog.vue';
export { default as EngineErrorAlert } from './components/EngineErrorAlert.vue';

// Export LoQE — Local Query Engine DuckDB
export { useLoQE } from './composables/useLoQE';
export { LoQEEngine } from './composables/loqe/LoQEEngine';
export { useLoQEStore } from './stores/loqe';
export type {
  LoQEConfig,
  LoQEQueryResult,
  LoQECatalogConfig,
  LoQEExtension,
  LoQEHistoryEntry,
  LoQEPersistedCatalog,
  AttachedCatalog,
  SqlCompletionItem,
} from './composables/loqe/types';
// SQL for LoQE: names and values quoted, e.g. a "Query in LoQE" tab's text is
// String(sql`SELECT * FROM ${tableIdent(warehouse, namespaceId, table)} LIMIT 100;`).
export { sql, ident, literal, num, tableIdent, userSql, type Sql } from './composables/loqe/sql';

// Runtime action lists (the enums are types only). Exported so panes that let a
// user pick an action — e.g. the Cedar resolve/check pane in the Plus console —
// read the same list the permission UI does instead of copying the union.
export { permissionActions } from './common/permissionActions';

// Namespace Contents tab: its selection, and how old per-type `?tab=` links map onto it.
export {
  contentSelectionFromQuery,
  contentSelectionToQuery,
  normalizeSelection,
  CONTENT_KINDS,
  LEGACY_CONTENT_TABS,
  type ContentKind,
  type ContentSelection,
  type ContentType,
} from './common/namespaceContents';

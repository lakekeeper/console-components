import { inject } from 'vue';
import { permissionActions } from '@/common/permissionActions';
import {
  errorMessage,
  logError,
  isClientError,
  isNotFoundError,
  isForbiddenError,
  isNotImplementedError,
} from '@/common/errorUtils';
import {
  NamespaceResponse,
  SearchTabularRequest,
  SearchTabularResponse,
  SoftDeletionQueueConfig,
  GrantListOptions,
  GrantPrincipalFilter,
} from '@/common/interfaces';
import {
  ListTasksRequest,
  ListTasksResponse,
  GetTaskDetailsResponse,
  ControlTasksRequest,
  ControlTaskAction,
  ListProjectTasksRequest,
  ListProjectTasksResponse,
  GetProjectTaskDetailsResponse,
  GetTaskLogCleanupConfig,
  SetTaskLogCleanupConfig,
  ColumnTags,
} from '@/gen/management/types.gen';
import { Type } from '@/common/enums';
import { currentAccessToken, clearPersistedAuthSession } from '@/plugins/authToken';
import * as ice from '@/gen/iceberg/sdk.gen';
import * as iceClient from '@/gen/iceberg/client.gen';
import {
  GetNamespaceResponse,
  ListTablesResponse,
  LoadTableResultWritable,
  LoadViewResultWritable,
  Namespace,
  PageToken,
} from '@/gen/iceberg/types.gen';
import JSONBig from 'json-bigint';

import * as mng from '@/gen/management/sdk.gen';
import * as mngClient from '@/gen/management/client.gen';

import * as gt from '@/gen/generic-table/sdk.gen';
import * as gtClient from '@/gen/generic-table/client.gen';
import {
  CreateGenericTableRequest,
  ListGenericTablesResponse,
  LoadGenericTableResponse,
  LoadGenericTableCredentialsResponse,
} from '@/gen/generic-table/types.gen';
import {
  CreateRoleRequest,
  CreateWarehouseRequest,
  CreateWarehouseResponse,
  GetEndpointStatisticsRequest,
  GetEndpointStatisticsResponse,
  GetNamespaceAuthPropertiesResponse,
  GetNamespaceProtectionResponse,
  GetProjectResponse,
  GetWarehouseResponse,
  GetWarehouseStatisticsResponse,
  ListDeletedTabularsResponse,
  ListRolesResponse,
  ListRoleMembersResponse,
  ListUserRolesResponse,
  ListRoleMemberOfResponse,
  ManagedBy,
  RoleMemberRef,
  RoleMemberType,
  ListWarehousesResponse,
  NamespaceAction,
  NamespaceAssignment,
  ProjectAssignment,
  MoveNamespaceResponse,
  ProtectionResponse,
  RoleMetadata,
  // New action types
  OpenFgaServerAction,
  OpenFgaProjectAction,
  OpenFgaWarehouseAction,
  OpenFgaNamespaceAction,
  OpenFgaTableAction,
  OpenFgaViewAction,
  OpenFgaGenericTableAction,
  OpenFgaRoleAction,
  LakekeeperServerAction,
  LakekeeperProjectAction,
  LakekeeperWarehouseAction,
  LakekeeperNamespaceAction,
  LakekeeperTableAction,
  LakekeeperViewAction,
  LakekeeperGenericTableAction,
  LakekeeperRoleActionKind,
  LakekeeperUserAction,
  LakekeeperTagAction,
  PurgeQueueConfig,
  RenameProjectRequest,
  Role,
  RoleAssignment,
  SearchRoleResponse,
  SearchUserResponse,
  ServerAssignment,
  ServerInfo,
  SetWarehouseProtectionResponse,
  StorageCredential,
  StorageProfile,
  StorageSettings,
  TableAssignment,
  GenericTableAssignment,
  TabularDeleteProfile,
  TimeWindowSelector,
  UpdateRoleRequest,
  User,
  ViewAssignment,
  WarehouseAssignment,
  WarehouseFilter,
  // Governance tags
  CreateTagDefinitionRequest,
  UpdateTagDefinitionRequest,
  TagDefinition,
  TagScope,
  ListTagDefinitionsResponse,
  ListTagAttachmentsResponse,
  ListTagsResponse,
  TagAttachment,
  AppliedTag,
  TagAssignment,
  TagRelation,
  GetTagAssignmentsResponse,
  ValidateWarehouseResponse,
  // Grants [Preview]
  ApplyGrantsRequest,
  ListGrantsResponse,
  ResourceGrantablePrivilegesResponse,
  GrantablePrivilegesResponse,
} from '@/gen/management/types.gen';

import { useUserStore } from '@/stores/user';
import { useVisualStore } from '@/stores/visual';
import { useNotificationStore } from '@/stores/notifications';
import { App } from 'vue';

// Config injected from app
let appConfig: any = null;

// General
// The catalog resolves a request's project from `x-project-id`; without it the
// server falls back to the default project and rejects warehouses that live in
// another one.
const currentProjectId = (): string => {
  const visual = useVisualStore();
  return visual.projectSelected['project-id'] || visual.getServerInfo()['default-project-id'] || '';
};

/**
 * The project header, or nothing at all.
 *
 * The raw `fetch` calls below bypass the interceptor, and each one spelled the
 * header out — so before the store has a project and before the server has
 * answered with its default they sent `x-project-id: `, which the catalog
 * rejects outright instead of falling back. Same rule as
 * `attachRequestContext`, in one place so the two cannot drift.
 */
function projectHeader(): Record<string, string> {
  const projectId = currentProjectId();
  return projectId ? { 'x-project-id': projectId } : {};
}

/**
 * Attaches the token and the project to every request, as they are at the time
 * the request is made.
 *
 * Neither belongs in `setConfig`. A configured header is captured whenever
 * `init()` last ran, and the Iceberg wrappers — `listNamespaces`, `loadTable`
 * and the rest — do not call `init()` at all, so after a project switch they
 * kept sending the previous project until some unrelated management call
 * happened to refresh it, and the catalog answered for the wrong project.
 *
 * A wrapper that names its own project still wins: those pass the header on the
 * call, which is already on the request by the time this runs, so it is only
 * filled in where it is missing. An empty one is left off entirely rather than
 * sent blank — before the store has a project and before the server has
 * answered with its default, there is no answer to give, and the catalog
 * rejects the empty string instead of falling back.
 */
function attachRequestContext(request: Request): Request {
  const accessToken = currentAccessToken(appConfig?.idpAuthority, appConfig?.idpClientId);
  if (accessToken) request.headers.set('Authorization', `Bearer ${accessToken}`);
  if (!request.headers.get('x-project-id')) {
    const projectId = currentProjectId();
    if (projectId) request.headers.set('x-project-id', projectId);
    else request.headers.delete('x-project-id');
  }
  return request;
}

// `init()` runs at the top of nearly every wrapper, and `interceptors.use` is a
// push, not a set: registering from there added one more copy of the same
// interceptor per call, so a long session ran hundreds of them on every
// request. They are registered once and left alone; nothing in them is
// captured, so there is never a reason to replace them.
let interceptorsRegistered = false;

function init() {
  // Neither the token nor the project is captured here; both are read per
  // request in `attachRequestContext`.
  mngClient.client.setConfig({ baseUrl: icebergCatalogUrl() });
  iceClient.client.setConfig({ baseUrl: icebergCatalogUrlSuffixed() });
  gtClient.client.setConfig({ baseUrl: icebergCatalogUrl() });

  if (interceptorsRegistered) return;
  interceptorsRegistered = true;
  mngClient.client.interceptors.request.use(attachRequestContext);
  iceClient.client.interceptors.request.use(attachRequestContext);
  gtClient.client.interceptors.request.use(attachRequestContext);
}

const icebergCatalogUrl = (): string => {
  let url = appConfig.icebergCatalogUrl;

  if (url === '' || url === undefined) {
    url = `${location.protocol}//${location.hostname}${location.port ? `:${location.port}` : ''}`;
  }

  return url.substring(url.length - 1) === '/' ? url : `${url}/`;
};

const icebergCatalogUrlSuffixed = (): string => {
  return icebergCatalogUrl() + 'catalog/';
};

/**
 * Checks if the server is using OpenFGA as the authorization backend.
 *
 * This should ONLY be used to conditionally call `/assignments` endpoints,
 * which are OpenFGA-specific.
 *
 * Both `/authorizer-actions` and catalog `/actions` endpoints work with
 * ALL authorization backends (allow-all, openfga, cedar, opa, and future backends).
 *
 * @param serverInfo - The server information object
 * @returns true if the backend is OpenFGA, false otherwise
 */
function isOpenFGABackend(serverInfo: ServerInfo): boolean {
  return serverInfo['authz-backend'] === 'openfga';
}

function parseErrorText(errorText: string): { message: string; code: number } {
  const messageMatch = errorText.match(/: (.*) at/);
  const codeMatch = errorText.match(/: (.*):/);

  const message = messageMatch ? messageMatch[1] : errorText;
  const code = codeMatch ? parseInt(codeMatch[1]) : 0;

  return { message, code };
}

/**
 * Normalize a namespace path to use the \x1F unit separator expected by the Iceberg REST API.
 * Consumers may pass dot-separated (display format) or \x1F-separated (API format).
 * If no \x1F is present, dots are treated as part separators and converted.
 */
function normalizeNamespacePath(ns: string): string {
  if (ns.includes('\x1F')) return ns;
  return ns.split('.').join('\x1F');
}

export function handleError(error: any, functionError: Error | string, notify?: boolean) {
  try {
    // For 4xx client errors (403 forbidden, 404 not found, etc.), don't log at all.
    // These are expected errors handled by the UI (router.back(), error alerts, etc.).
    // Only log 5xx server errors and unknown errors.
    if (!isClientError(error)) {
      logError('handleError', error);
    }

    // 403 errors always show a snackbar so the user knows they lack permission.
    // 404 errors are handled inline by the UI (v-alert, router.replace to parent, etc.)
    // and don't show a snackbar unless the caller explicitly requested notification (notify=true).
    if (isNotFoundError(error) && notify !== true) {
      return;
    }

    // Check if this is an authorization error due to missing/invalid token.
    // The server may return 400 (not 401) with "invalid HTTP header (authorization)"
    // when the token is expired or malformed. Treat this the same as a 401.
    const errorMsg =
      typeof error === 'string' ? error : error?.error?.message || error?.message || '';
    if (
      (error === 'invalid HTTP header (authorization)' ||
        errorMsg.includes('invalid HTTP header (authorization)')) &&
      // With authentication disabled there is no login flow, so skip the redirect
      // (it would cause a /login ↔ /bootstrap loop) and fall through to the snackbar
      // feedback path below instead of returning early.
      appConfig?.enabledAuthentication !== false
    ) {
      // Prevent redirect loop: don't redirect if already on login/logout/callback pages
      const currentPath = window.location.pathname;
      if (
        currentPath.includes('/login') ||
        currentPath.includes('/logout') ||
        currentPath.includes('/callback')
      ) {
        console.warn('Already on auth page, skipping redirect to prevent loop');
        return;
      }

      console.warn('Invalid authorization header (400), redirecting to login...');
      const userStore = useUserStore();
      userStore.unsetUser();
      const baseUrl = appConfig?.baseUrlPrefix || '';
      window.location.href = `${baseUrl}/ui/login`;
      return;
    }

    // If functionError is a string, use it directly as the function name
    // Otherwise, extract from stack trace
    const functionName =
      typeof functionError === 'string'
        ? functionError
        : functionError.stack?.split('\n')[1]?.trim()?.split(' ')[1]?.replace('Object.', '') ||
          'unknown';

    // Don't redirect to server-offline for task management failures or if it's already marked as a task error
    if (error.message === 'Failed to fetch') {
      if (window.location.pathname !== '/server-offline') {
        console.warn('Server appears offline, would redirect to /server-offline');
        // window.location.href = '/server-offline'; // Uncomment if routing is available
      }
      return;
    }

    // Check if this is a task management related error
    // const isTaskFunction = ['listTasks', 'getTaskDetails', 'controlTasks'].includes(functionName);
    // For task management errors, just log them without redirecting
    // if (isTaskFunction || error.isTaskManagementError) {
    //   console.warn('Task management error (not redirecting):', error);
    //   return;
    // }

    // Pass notify through to setError to control both snackbar and notification behavior
    // notify=false: completely silent, notify=true: snackbar + notification, notify=undefined: snackbar only
    setError(error, 3000, functionName, Type.ERROR, notify);
  } catch (newError: any) {
    if (typeof newError === 'string' && error.includes('net::ERR_CONNECTION_REFUSED')) {
      console.error('Connection refused');
    } else {
      console.error('Failed to handle error', newError);
    }
  }
}

function setError(error: any, ttl: number, functionCaused: string, type: Type, notify?: boolean) {
  const visual = useVisualStore();
  const notificationStore = useNotificationStore();
  try {
    let message = '';
    let code = 0;

    if (typeof error === 'string') {
      const data = parseErrorText(error);
      message = data.message;
      code = data.code;
      // Check if the string message indicates authentication failure
      if (
        code === 401 ||
        message.toLowerCase().includes('failed to authenticate') ||
        message.toLowerCase().includes('invalid http header (authorization)')
      ) {
        code = 401;
      }
    } else {
      const api_error_type = error?.error?.type || '';
      const msg = errorMessage(error, 'An unknown error occurred');
      const statusCode = error?.error?.code || error?.status || error?.response?.status || 0;

      // Check if message indicates authentication failure
      if (
        statusCode === 401 ||
        msg.toLowerCase().includes('failed to authenticate') ||
        msg.toLowerCase().includes('invalid http header (authorization)')
      ) {
        code = 401;
      }

      if (api_error_type !== '') {
        message = `${api_error_type}: ${msg}`;
      } else {
        message = msg;
      }

      // Check multiple possible locations for the status code
      code = code || statusCode;
    }

    // When authentication is disabled there is no login to perform, so a 401
    // (e.g. from whoami, which has no principal without auth) must NOT redirect
    // to /login — doing so creates a /login ↔ /bootstrap loop. Skip the redirect
    // and fall through to the snackbar below so the user still gets feedback.
    if (code === 401 && appConfig?.enabledAuthentication !== false) {
      console.warn('Authentication failed (401), redirecting to login...');
      const currentPath = window.location.pathname;
      if (
        currentPath.includes('/login') ||
        currentPath.includes('/logout') ||
        currentPath.includes('/callback')
      ) {
        console.warn('Already on auth page, skipping redirect to prevent loop');
        return;
      }
      const userStore = useUserStore();
      userStore.unsetUser();
      // Only when the token itself was rejected. Clearing the store alone is
      // not enough there: the request interceptor falls back to the persisted
      // OIDC session, which is unexpired by the clock and would re-attach the
      // very token the server refused, looping through login.
      //
      // Every other 401 leaves that session alone. `whoami` answers 401 with no
      // principal before bootstrap, and the header can be missing while
      // oidc-client-ts is still rehydrating — discarding a good session in
      // either case breaks the very flow that was about to establish one.
      if (error?.error?.type === 'AuthenticationFailed') {
        clearPersistedAuthSession(appConfig?.idpAuthority, appConfig?.idpClientId);
      }
      // Redirect to login page immediately without showing snackbar
      const baseUrl = appConfig?.baseUrlPrefix || '';
      window.location.href = `${baseUrl}/ui/login`;
      return; // Exit early to prevent snackbar from showing
    }

    // Instance-level access denial: the user has no access to this instance at all
    // (any authenticated call returns "not permitted to access this instance"). This
    // is surfaced by the No-Access page redirect, so never nag with a snackbar for it.
    // Per-resource 403s (e.g. "not permitted to delete warehouse X") still notify.
    if (code === 403 && message.toLowerCase().includes('access this instance')) {
      return;
    }

    // Listing projects is what every landing surface does on its own: home
    // counts them, the app bar's switcher lists them, the projects page is
    // made of them. A user without that permission would be told three times
    // before touching anything, for a refusal they cannot act on. Each of
    // those surfaces says so where the list would have been instead.
    if (code === 403 && functionCaused === 'loadProjectList') {
      return;
    }

    // Show snackbar for immediate user feedback unless notify is explicitly false
    if (notify !== false) {
      visual.setSnackbarMsg({
        function: functionCaused,
        text: message,
        ttl,
        ts: Date.now(),
        type,
      });
    }

    // Only add to notification store for persistent notifications if notify is true
    if (notify) {
      notificationStore.addNotification({
        function: functionCaused,
        stack: error?.error?.stack || [],
        text: message,
        type,
      });
    }
  } catch (newError) {
    console.error('Failed to set error', newError);
  }
}

// Server
async function getServerInfo(notify?: boolean): Promise<ServerInfo> {
  try {
    const client = mngClient.client;

    const visualStore = useVisualStore();

    const { data, error } = await mng.getServerInfo({ client });
    if (error) throw error;

    visualStore.setServerInfo(data as ServerInfo);

    if (notify) {
      handleSuccess('getServerInfo', 'Server information loaded successfully', notify ?? false);
    }
    return data as ServerInfo;
  } catch (error: any) {
    handleError(error, 'getServerInfo', notify ?? false);
    throw error;
  }
}

async function bootstrapServer(notify?: boolean): Promise<boolean> {
  try {
    const client = mngClient.client;

    const { error } = await mng.bootstrap({
      client,
      body: { 'accept-terms-of-use': true },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('bootstrapServer', 'Server bootstrapped successfully', notify);
    }
    return true;
  } catch (error: any) {
    console.error('Failed to bootstrap server', error);
    handleError(error, 'bootstrapServer', notify);
    throw error;
  }
}

// Project
async function loadProjectList(notify?: boolean): Promise<GetProjectResponse[]> {
  const startTime = Date.now();

  try {
    const visual = useVisualStore();
    const { data, error } = await mng.listProjects({ client: mngClient.client });
    if (error) throw error;

    if (data) {
      visual.setProjectList(data.projects || []);

      // Auto select project logic:
      // 1. Try to restore the last selected project (from persisted store)
      // 2. If not available, select the first project
      if (!visual.projectSelected['project-id']) {
        // No project currently selected, select the first one
        if (data.projects && data.projects.length > 0) {
          Object.assign(useVisualStore().projectSelected, data.projects[0]);
        }
      } else {
        // Check if the previously selected project still exists in the project list
        const previousProjectStillExists = data.projects?.some(
          (proj) => proj['project-id'] === visual.projectSelected['project-id'],
        );

        if (!previousProjectStillExists && data.projects && data.projects.length > 0) {
          // Previously selected project no longer exists, select the first one
          Object.assign(useVisualStore().projectSelected, data.projects[0]);
        }
        // If previousProjectStillExists, keep the current selection (already in the store)
      }
    }

    const result = data?.projects || [];

    // Show success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      if (notify) {
        handleSuccess(
          'loadProjectList',
          `Loaded ${result.length} project(s) successfully (${duration}ms)`,
          notify,
        );
      }
    }

    return result;
  } catch (error: any) {
    handleError(error, 'loadProjectList', notify);
    throw error;
  }
}

async function getProject(projectId: string, notify?: boolean): Promise<GetProjectResponse> {
  try {
    const { data, error } = await mng.getProject({
      client: mngClient.client,
      headers: { 'x-project-id': projectId },
    });
    if (error) throw error;

    if (data === undefined) {
      throw new Error('Failed to get project');
    }

    if (notify) {
      handleSuccess('getProject', `Project '${data['project-name']}' loaded`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'getProject', notify);
    throw error;
  }
}

async function createProject(name: string, notify?: boolean): Promise<string> {
  const startTime = Date.now();

  try {
    const { data, error } = await mng.createProject({
      client: mngClient.client,
      body: { 'project-name': name },
    });
    if (error) throw error;

    const projectId = data?.['project-id'] ?? '';

    // Show success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      handleSuccess(
        'createProject',
        `Project "${name}" created successfully (${duration}ms)`,
        notify,
      );
    }

    return projectId;
  } catch (error: any) {
    handleError(error, 'createProject', notify);
    throw error;
  }
}
async function deleteProject(projectId: string, notify?: boolean): Promise<boolean> {
  const startTime = Date.now();

  try {
    const { error } = await mng.deleteProject({
      client: mngClient.client,
      headers: { 'x-project-id': projectId },
    });
    if (error) throw error;

    // Show success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      handleSuccess('deleteProject', `Project deleted successfully (${duration}ms)`, notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'deleteProject', notify);
    throw error;
  }
}

async function renameProject(
  body: RenameProjectRequest,
  projectId: string,
  notify?: boolean,
): Promise<boolean> {
  const startTime = Date.now();

  try {
    const { error } = await mng.renameProject({
      client: mngClient.client,
      body,
      headers: { 'x-project-id': projectId },
    });
    if (error) throw error;

    // Capture success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      handleSuccess('renameProject', `Project renamed successfully (${duration}ms)`, notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'renameProject', notify);
    throw error;
  }
}

async function getEndpointStatistics(
  warehouseFilter: WarehouseFilter,
  range_specifier?: null | TimeWindowSelector,
  status_codes?: Array<number> | null,
  notify?: boolean,
): Promise<GetEndpointStatisticsResponse> {
  try {
    init();

    const getEndpointStatisticsRequest: GetEndpointStatisticsRequest = {
      'range-specifier': range_specifier || null,
      warehouse: warehouseFilter,
      'status-codes': status_codes || null,
    };

    const client = mngClient.client;

    const { data, error } = await mng.getEndpointStatistics({
      client,
      body: getEndpointStatisticsRequest,
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('getEndpointStatistics', 'Endpoint statistics loaded successfully', notify);
    }
    return data as GetEndpointStatisticsResponse;
  } catch (error) {
    handleError(error, 'getEndpointStatistics', notify);
    throw error;
  }
}

// Warehouse
async function listWarehouses(notify?: boolean): Promise<ListWarehousesResponse> {
  try {
    const client = mngClient.client;

    const { data, error } = await mng.listWarehouses({
      client,
    });

    if (error) throw error;

    const wh = data as ListWarehousesResponse;
    if (notify) {
      handleSuccess('listWarehouses', `${wh.warehouses?.length || 0} warehouses loaded`, notify);
    }
    return wh;
  } catch (error: any) {
    handleError(error, 'listWarehouses', notify);
    throw error;
  }
}

async function listWarehousesByProject(
  projectId: string,
  notify?: boolean,
): Promise<ListWarehousesResponse> {
  try {
    const client = mngClient.client;
    const { data, error } = await mng.listWarehouses({
      client,
      query: { projectId },
    });
    if (error) throw error;
    const wh = data as ListWarehousesResponse;
    if (notify) {
      handleSuccess(
        'listWarehousesByProject',
        `${wh.warehouses?.length || 0} warehouses loaded`,
        notify,
      );
    }
    return wh;
  } catch (error: any) {
    handleError(error, 'listWarehousesByProject', notify);
    throw error;
  }
}

async function getWarehouse(id: string, notify?: boolean): Promise<GetWarehouseResponse> {
  try {
    const client = mngClient.client;

    const { data, error } = await mng.getWarehouse({
      client,
      path: { warehouse_id: id },
    });
    if (error) throw error;

    const result = data as GetWarehouseResponse;
    if (notify) {
      handleSuccess('getWarehouse', `Warehouse loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'getWarehouse', notify);
    throw error;
  }
}

async function createWarehouse(
  wh: CreateWarehouseRequest,
  notify?: boolean,
): Promise<CreateWarehouseResponse> {
  const startTime = Date.now();

  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.createWarehouse({
      client,
      body: wh,
    });
    if (error) throw error;

    const result = data as CreateWarehouseResponse;

    // Capture success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      handleSuccess(
        'createWarehouse',
        `Warehouse "${wh['warehouse-name']}" created successfully (${duration}ms)`,
        notify,
      );
    }

    return result;
  } catch (error) {
    // Capture error notification if requested
    handleError(error, 'createWarehouse', notify);
    throw error;
  }
}

async function getWarehouseStatistics(
  whId: string,
  page_size?: number,
  page_token?: string,
  notify?: boolean,
): Promise<GetWarehouseStatisticsResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getWarehouseStatistics({
      client,
      path: {
        warehouse_id: whId,
      },
      query: {
        page_size: page_size,
        page_token: page_token,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('getWarehouseStatistics', 'Warehouse statistics loaded successfully', notify);
    }
    return data as GetWarehouseStatisticsResponse;
  } catch (error) {
    handleError(error, 'getWarehouseStatistics', notify);
    throw error;
  }
}

async function deleteWarehouse(whId: string, notify?: boolean) {
  const startTime = Date.now();

  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.deleteWarehouse({
      client,
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    // Show success notification if requested
    if (notify) {
      const duration = Date.now() - startTime;
      handleSuccess('deleteWarehouse', `Warehouse deleted successfully (${duration}ms)`, notify);
    }

    return data;
  } catch (error) {
    handleError(error, 'deleteWarehouse', notify);
    throw error;
  }
}

async function listDeletedTabulars(
  id: string,
  namespaceId: string,
  pageSizeNumber?: number,
  pageToken?: string,
  notify?: boolean,
): Promise<ListDeletedTabularsResponse> {
  try {
    const client = mngClient.client;

    const { data, error } = await mng.listDeletedTabulars({
      client,
      path: { warehouse_id: id },
      query: {
        namespaceId,
        pageSize: pageSizeNumber,
        pageToken,
      },
    });
    if (error) throw error;

    const result = data as ListDeletedTabularsResponse;
    if (notify) {
      handleSuccess(
        'listDeletedTabulars',
        `${result.tabulars?.length || 0} deleted tabulars loaded`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'listDeletedTabulars', notify);
    throw error;
  }
}

async function renameWarehouse(whId: string, name: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error: renameError } = await mng.renameWarehouse({
      client,
      body: { 'new-name': name },
      path: {
        warehouse_id: whId,
      },
    });
    if (renameError) throw renameError;

    if (notify) {
      handleSuccess('renameWarehouse', `Warehouse renamed to '${name}'`, notify);
    }
    return true;
  } catch (error: any) {
    console.error('Failed to rename warehouse', error);
    handleError(error, 'renameWarehouse', notify);
    throw error;
  }
}

async function updateStorageCredential(
  whId: string,
  storageCredentials: StorageCredential,
  notify?: boolean,
) {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.updateStorageCredential({
      client,
      body: { 'new-storage-credential': storageCredentials },
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('updateStorageCredential', 'Storage credential updated successfully', notify);
    }
    return data;
  } catch (error) {
    handleError(error, 'updateStorageCredential');
    throw error;
  }
}
async function updateStorageProfile(
  whId: string,
  storageCredentials: StorageCredential,
  storageProfile: StorageProfile,
  notify?: boolean,
) {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.updateStorageProfile({
      client,
      body: {
        'storage-profile': storageProfile,
        'storage-credential': storageCredentials,
      },
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('updateStorageProfile', 'Storage profile updated successfully', notify);
    }
    return data;
  } catch (error) {
    handleError(error, 'updateStorageProfile');
    throw error;
  }
}

// Changes storage settings and keeps the stored credential. The server tests
// storage access with that credential before it saves, so this takes a few
// seconds. Errors are not reported here unless asked: the caller says them in
// place, beside the setting that was refused.
async function updateStorageSettings(
  whId: string,
  settings: StorageSettings,
  notify?: boolean,
): Promise<GetWarehouseResponse> {
  try {
    init();
    const { data, error } = await mng.updateStorageSettings({
      client: mngClient.client,
      body: settings,
      path: { warehouse_id: whId },
    });
    if (error) throw error;
    if (notify) handleSuccess('updateStorageSettings', 'Storage settings saved', notify);
    return data as GetWarehouseResponse;
  } catch (error) {
    handleError(error, 'updateStorageSettings', notify);
    throw error;
  }
}

/**
 * Toast wording for a validation report. `valid` stays true when checks only
 * warn (see `ValidationCheckStatus`), so announcing such a report as plainly
 * valid would hide the advisories the caller is meant to act on.
 */
function validationSummaryMsg(subject: string, result: ValidateWarehouseResponse): string {
  if (!result.valid) return `${subject} is invalid`;
  const warnings = result.checks.filter((c) => c.status === 'warning').length;
  if (!warnings) return `${subject} is valid`;
  return `${subject} is valid with ${warnings} warning${warnings === 1 ? '' : 's'}`;
}

async function validateWarehouse(
  wh: CreateWarehouseRequest,
  notify?: boolean,
): Promise<ValidateWarehouseResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.validateWarehouse({
      client,
      body: wh,
    });
    if (error) throw error;

    const result = data as ValidateWarehouseResponse;
    if (notify) {
      handleSuccess(
        'validateWarehouse',
        validationSummaryMsg('Warehouse configuration', result),
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'validateWarehouse', notify);
    throw error;
  }
}

async function validateStorageProfile(
  whId: string,
  storageCredential: StorageCredential | null | undefined,
  storageProfile: StorageProfile,
  notify?: boolean,
): Promise<ValidateWarehouseResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.validateStorageProfile({
      client,
      body: {
        'storage-profile': storageProfile,
        'storage-credential': storageCredential,
      },
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    const result = data as ValidateWarehouseResponse;
    if (notify) {
      handleSuccess(
        'validateStorageProfile',
        validationSummaryMsg('Storage profile', result),
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'validateStorageProfile', notify);
    throw error;
  }
}

async function validateStorageCredential(
  whId: string,
  storageCredential: StorageCredential,
  notify?: boolean,
): Promise<ValidateWarehouseResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.validateStorageCredential({
      client,
      body: { 'new-storage-credential': storageCredential },
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    const result = data as ValidateWarehouseResponse;
    if (notify) {
      handleSuccess(
        'validateStorageCredential',
        validationSummaryMsg('Storage credential', result),
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'validateStorageCredential', notify);
    throw error;
  }
}

async function validateStorageAccess(
  whId: string,
  notify?: boolean,
): Promise<ValidateWarehouseResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.validateStorageAccess({
      client,
      path: {
        warehouse_id: whId,
      },
    });
    if (error) throw error;

    const result = data as ValidateWarehouseResponse;
    if (notify) {
      handleSuccess(
        'validateStorageAccess',
        validationSummaryMsg('Storage access', result),
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'validateStorageAccess', notify);
    throw error;
  }
}

async function updateWarehouseDeleteProfile(
  whId: string,
  deleteProfile: TabularDeleteProfile,
  notify?: boolean,
) {
  try {
    init();

    const client = mngClient.client;

    const { error: deleteProfileError } = await mng.updateWarehouseDeleteProfile({
      client,
      body: {
        'delete-profile': deleteProfile,
      },
      path: {
        warehouse_id: whId,
      },
    });
    if (deleteProfileError) throw deleteProfileError;

    if (notify) {
      handleSuccess('updateWarehouseDeleteProfile', 'Delete profile updated successfully', notify);
    }
    return true;
  } catch (error) {
    handleError(error, 'updateWarehouseDeleteProfile');
    throw error;
  }
}

async function getWarehouseById(warehouseId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getWarehouseById({
      client,

      path: {
        warehouse_id: warehouseId,
      },
    });
    if (error) throw error;

    const result = data?.['managed-access'] ?? false;
    if (notify) {
      handleSuccess(
        'getWarehouseById',
        `Warehouse access status loaded: ${result ? 'managed access enabled' : 'managed access disabled'}`,
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'getWarehouseById');
    throw error;
  }
}

async function setWarehouseProtection(
  warehouseId: string,
  protected_state: boolean,
  notify?: boolean,
): Promise<SetWarehouseProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.setWarehouseProtection({
      client,

      path: {
        warehouse_id: warehouseId,
      },
      body: {
        protected: protected_state,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setWarehouseProtection',
        `Warehouse protection ${protected_state ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return data;
  } catch (error) {
    handleError(error, 'setWarehouseProtection');
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Governance tags
//
// NOTE: these are unrelated to the Iceberg version tags handled by the
// createTag / renameTag / deleteTag functions below (those are git-like table
// refs). Governance tags are a project-scoped vocabulary (tag definitions)
// applied to catalog entities (warehouse / namespace / table / view /
// generic-table / column).
// ---------------------------------------------------------------------------

// Tag definitions (project vocabulary)

async function listTagDefinitions(
  pageSize?: number,
  pageToken?: string,
  name?: string,
  notify?: boolean,
): Promise<ListTagDefinitionsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTagDefinitions({
      client,
      query: { pageSize, pageToken, name },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTagDefinitions', notify);
    throw error;
  }
}

// Definition pickers across the UI (apply-tag forms, filter rails, the
// vocabulary manager) all want "every" definition, not one page of it — follow
// next-page-token until exhausted rather than relying on a single large
// pageSize, which silently truncates once a project has more tags than that.
async function listAllTagDefinitions(name?: string, notify?: boolean): Promise<TagDefinition[]> {
  const all: TagDefinition[] = [];
  let pageToken: string | undefined;
  do {
    const res = await listTagDefinitions(100, pageToken, name, notify);
    all.push(...(res['tag-definitions'] ?? []));
    pageToken = res['next-page-token'] ?? undefined;
  } while (pageToken);
  return all;
}

async function createTagDefinition(
  body: CreateTagDefinitionRequest,
  notify?: boolean,
): Promise<TagDefinition> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.createTagDefinition({ client, body });
    if (error) throw error;
    handleSuccess('createTagDefinition', `Tag '${body.name}' created successfully`, notify);
    return data;
  } catch (error) {
    handleError(error, 'createTagDefinition', notify);
    throw error;
  }
}

async function getTagDefinition(tagDefinitionId: string, notify?: boolean): Promise<TagDefinition> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getTagDefinition({
      client,
      path: { tag_definition_id: tagDefinitionId },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getTagDefinition', notify);
    throw error;
  }
}

async function updateTagDefinition(
  tagDefinitionId: string,
  body: UpdateTagDefinitionRequest,
  notify?: boolean,
): Promise<TagDefinition> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.updateTagDefinition({
      client,
      path: { tag_definition_id: tagDefinitionId },
      body,
    });
    if (error) throw error;
    handleSuccess('updateTagDefinition', `Tag '${body.name}' updated successfully`, notify);
    return data;
  } catch (error) {
    handleError(error, 'updateTagDefinition', notify);
    throw error;
  }
}

async function deleteTagDefinition(tagDefinitionId: string, notify?: boolean): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteTagDefinition({
      client,
      path: { tag_definition_id: tagDefinitionId },
    });
    if (error) throw error;
    handleSuccess('deleteTagDefinition', 'Tag definition deleted successfully', notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteTagDefinition', notify);
    throw error;
  }
}

async function listTagAttachments(
  tagDefinitionId: string,
  filters?: {
    value?: string;
    targetType?: TagScope;
    createdAfter?: string;
    createdBefore?: string;
    warehouseId?: string;
    pageSize?: number;
    pageToken?: string;
  },
  notify?: boolean,
): Promise<ListTagAttachmentsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTagAttachments({
      client,
      path: { tag_definition_id: tagDefinitionId },
      query: {
        value: filters?.value,
        targetType: filters?.targetType,
        createdAfter: filters?.createdAfter,
        createdBefore: filters?.createdBefore,
        warehouseId: filters?.warehouseId,
        pageSize: filters?.pageSize,
        pageToken: filters?.pageToken,
      },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTagAttachments', notify);
    throw error;
  }
}

// The reverse-lookup viewer wants every attachment matching its filters, not
// one page — same next-page-token follow-through as listAllTagDefinitions.
async function listAllTagAttachments(
  tagDefinitionId: string,
  filters?: Omit<NonNullable<Parameters<typeof listTagAttachments>[1]>, 'pageSize' | 'pageToken'>,
  notify?: boolean,
): Promise<TagAttachment[]> {
  const all: TagAttachment[] = [];
  let pageToken: string | undefined;
  do {
    const res = await listTagAttachments(
      tagDefinitionId,
      { ...filters, pageSize: 100, pageToken },
      notify,
    );
    all.push(...(res.attachments ?? []));
    pageToken = res['next-page-token'] ?? undefined;
  } while (pageToken);
  return all;
}

// Tag permissions (OpenFGA): who owns a tag definition and who may apply it.
async function getTagAssignmentsById(
  tagDefinitionId: string,
  relations?: TagRelation[],
): Promise<GetTagAssignmentsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getTagAssignmentsById({
      client,
      path: { tag_definition_id: tagDefinitionId },
      query: { relations },
    });
    if (error) throw error;
    return data as GetTagAssignmentsResponse;
  } catch (error) {
    handleError(error, 'getTagAssignmentsById');
    throw error;
  }
}

async function updateTagAssignmentsById(
  tagDefinitionId: string,
  deletes: TagAssignment[],
  writes: TagAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update tag assignments: OpenFGA backend is required');
      return false;
    }

    init();
    const client = mngClient.client;
    const { error } = await mng.updateTagAssignmentsById({
      client,
      path: { tag_definition_id: tagDefinitionId },
      body: { deletes, writes },
    });
    if (error) throw error;
    handleSuccess('updateTagAssignmentsById', 'Tag permissions updated', notify);
    return true;
  } catch (error) {
    handleError(error, 'updateTagAssignmentsById', notify);
    return false;
  }
}

// Entity tag attachments

async function listWarehouseTags(
  warehouseId: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listWarehouseTags({
      client,
      path: { warehouse_id: warehouseId },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listWarehouseTags', notify);
    throw error;
  }
}

async function setWarehouseTag(
  warehouseId: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setWarehouseTag({
      client,
      path: { warehouse_id: warehouseId, tag_name: tagName },
      body: { value },
    });
    if (error) throw error;
    handleSuccess('setWarehouseTag', `Tag '${tagName}' applied`, notify);
    return data;
  } catch (error) {
    handleError(error, 'setWarehouseTag', notify);
    throw error;
  }
}

async function deleteWarehouseTag(
  warehouseId: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteWarehouseTag({
      client,
      path: { warehouse_id: warehouseId, tag_name: tagName },
    });
    if (error) throw error;
    handleSuccess('deleteWarehouseTag', `Tag '${tagName}' removed`, notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteWarehouseTag', notify);
    throw error;
  }
}

async function listNamespaceTags(
  warehouseId: string,
  namespaceId: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listNamespaceTags({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listNamespaceTags', notify);
    throw error;
  }
}

async function setNamespaceTag(
  warehouseId: string,
  namespaceId: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setNamespaceTag({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId, tag_name: tagName },
      body: { value },
    });
    if (error) throw error;
    handleSuccess('setNamespaceTag', `Tag '${tagName}' applied`, notify);
    return data;
  } catch (error) {
    handleError(error, 'setNamespaceTag', notify);
    throw error;
  }
}

async function deleteNamespaceTag(
  warehouseId: string,
  namespaceId: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteNamespaceTag({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId, tag_name: tagName },
    });
    if (error) throw error;
    handleSuccess('deleteNamespaceTag', `Tag '${tagName}' removed`, notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteNamespaceTag', notify);
    throw error;
  }
}

async function listTableTags(
  warehouseId: string,
  tableId: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTableTags({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTableTags', notify);
    throw error;
  }
}

async function setTableTag(
  warehouseId: string,
  tableId: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setTableTag({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId, tag_name: tagName },
      body: { value },
    });
    if (error) throw error;
    handleSuccess('setTableTag', `Tag '${tagName}' applied`, notify);
    return data;
  } catch (error) {
    handleError(error, 'setTableTag', notify);
    throw error;
  }
}

async function deleteTableTag(
  warehouseId: string,
  tableId: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteTableTag({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId, tag_name: tagName },
    });
    if (error) throw error;
    handleSuccess('deleteTableTag', `Tag '${tagName}' removed`, notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteTableTag', notify);
    throw error;
  }
}

async function listViewTags(
  warehouseId: string,
  viewId: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listViewTags({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listViewTags', notify);
    throw error;
  }
}

async function setViewTag(
  warehouseId: string,
  viewId: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setViewTag({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId, tag_name: tagName },
      body: { value },
    });
    if (error) throw error;
    handleSuccess('setViewTag', `Tag '${tagName}' applied`, notify);
    return data;
  } catch (error) {
    handleError(error, 'setViewTag', notify);
    throw error;
  }
}

async function deleteViewTag(
  warehouseId: string,
  viewId: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteViewTag({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId, tag_name: tagName },
    });
    if (error) throw error;
    handleSuccess('deleteViewTag', `Tag '${tagName}' removed`, notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteViewTag', notify);
    throw error;
  }
}

async function listGenericTableTags(
  warehouseId: string,
  genericTableId: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listGenericTableTags({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listGenericTableTags', notify);
    throw error;
  }
}

async function setGenericTableTag(
  warehouseId: string,
  genericTableId: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setGenericTableTag({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId, tag_name: tagName },
      body: { value },
    });
    if (error) throw error;
    handleSuccess('setGenericTableTag', `Tag '${tagName}' applied`, notify);
    return data;
  } catch (error) {
    handleError(error, 'setGenericTableTag', notify);
    throw error;
  }
}

async function deleteGenericTableTag(
  warehouseId: string,
  genericTableId: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteGenericTableTag({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId, tag_name: tagName },
    });
    if (error) throw error;
    handleSuccess('deleteGenericTableTag', `Tag '${tagName}' removed`, notify);
    return true;
  } catch (error) {
    handleError(error, 'deleteGenericTableTag', notify);
    throw error;
  }
}

// Column tags (path uses the column name)

async function listTableColumnTags(
  warehouseId: string,
  tableId: string,
  columnName: string,
  effective?: boolean,
  notify?: boolean,
): Promise<ListTagsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTableColumnTags({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId, column_name: columnName },
      query: { effective },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTableColumnTags', notify);
    throw error;
  }
}

async function setTableColumnTag(
  warehouseId: string,
  tableId: string,
  columnName: string,
  tagName: string,
  value?: string | null,
  notify?: boolean,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setTableColumnTag({
      client,
      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
        column_name: columnName,
        tag_name: tagName,
      },
      body: { value },
    });
    if (error) throw error;
    handleSuccess(
      'setTableColumnTag',
      `Tag '${tagName}' applied to column '${columnName}'`,
      notify,
    );
    return data;
  } catch (error) {
    handleError(error, 'setTableColumnTag', notify);
    throw error;
  }
}

// handleSuccess() always raises a snackbar — `notify` only controls the
// persistent notification store — so a caller that writes many columns in one
// gesture would stack one snackbar per column. These two are the silent
// variants for that case; the existing wrappers are untouched.
// One request for the whole table instead of one per column. The response keys
// columns by Iceberg field-id — stable across schema evolution, unlike names —
// so the caller resolves them against the current schema itself.
async function listAllColumnTags(
  warehouseId: string,
  tableId: string,
  notify?: boolean,
): Promise<ColumnTags[]> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listColumnTags({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
    });
    if (error) throw error;
    return data?.columns ?? [];
  } catch (error) {
    handleError(error, 'listAllColumnTags', notify);
    throw error;
  }
}

async function setTableColumnTagSilent(
  warehouseId: string,
  tableId: string,
  columnName: string,
  tagName: string,
  value?: string | null,
): Promise<AppliedTag> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.setTableColumnTag({
      client,
      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
        column_name: columnName,
        tag_name: tagName,
      },
      body: { value },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'setTableColumnTag', true);
    throw error;
  }
}

async function deleteTableColumnTagSilent(
  warehouseId: string,
  tableId: string,
  columnName: string,
  tagName: string,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteTableColumnTag({
      client,
      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
        column_name: columnName,
        tag_name: tagName,
      },
    });
    if (error) throw error;
    return true;
  } catch (error) {
    handleError(error, 'deleteTableColumnTag', true);
    throw error;
  }
}

async function deleteTableColumnTag(
  warehouseId: string,
  tableId: string,
  columnName: string,
  tagName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.deleteTableColumnTag({
      client,
      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
        column_name: columnName,
        tag_name: tagName,
      },
    });
    if (error) throw error;
    handleSuccess(
      'deleteTableColumnTag',
      `Tag '${tagName}' removed from column '${columnName}'`,
      notify,
    );
    return true;
  } catch (error) {
    handleError(error, 'deleteTableColumnTag', notify);
    throw error;
  }
}

async function setWarehouseFormatVersionPolicy(
  warehouseId: string,
  allowedFormatVersions: number[],
  defaultFormatVersion?: number | null,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.updateWarehouseFormatVersionPolicy({
      client,
      path: { warehouse_id: warehouseId },
      body: {
        'allowed-format-versions': allowedFormatVersions,
        'default-format-version': defaultFormatVersion ?? null,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setWarehouseFormatVersionPolicy',
        'Format-version policy updated successfully',
        notify,
      );
    }
    return true;
  } catch (error) {
    handleError(error, 'setWarehouseFormatVersionPolicy', notify);
    throw error;
  }
}

async function activateWarehouse(warehouseId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.activateWarehouse({
      client,
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('activateWarehouse', 'Warehouse activated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'activateWarehouse', notify);
    throw error;
  }
}

async function deactivateWarehouse(warehouseId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.deactivateWarehouse({
      client,
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('deactivateWarehouse', 'Warehouse deactivated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'deactivateWarehouse', notify);
    throw error;
  }
}

// Namespace
async function listNamespaces(
  id: string,
  parentNS?: string,
  page_token?: PageToken,
  notify?: boolean,
  pageSize: number = 100,
): Promise<NamespaceResponse> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.listNamespaces({
      client,
      path: {
        prefix: id,
      },
      query: {
        parent: parentNS,
        returnUuids: true,
        pageToken: page_token || undefined,
        pageSize,
      },
    });

    if (error) throw error;

    const namespaces = data.namespaces as Namespace[];
    const namespaceUuids = data['namespace-uuids'] as string[];
    const namespaceMap: Record<string, string> = {};

    namespaces.forEach((namespaceArray, index) => {
      const namespace = namespaceArray.join('.');
      namespaceMap[namespace] = namespaceUuids[index];
    });

    const result = {
      namespaceMap,
      namespaces,
      'next-page-token': data['next-page-token'] ?? undefined,
    };

    if (notify) {
      handleSuccess(
        'listNamespaces',
        `${namespaces.length} namespace(s) loaded successfully`,
        notify,
      );
    }

    return result;
  } catch (error: any) {
    handleError(error, 'listNamespaces', notify);
    throw error;
  }
}

async function loadNamespaceMetadata(
  id: string,
  namespace: string,
  notify?: boolean,
): Promise<GetNamespaceResponse> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.loadNamespaceMetadata({
      client,
      path: { namespace, prefix: id },
      query: { returnUuid: true },
    });

    if (error) throw error;

    const result = data as GetNamespaceResponse;
    if (notify) {
      handleSuccess(
        'loadNamespaceMetadata',
        `Namespace metadata for '${namespace}' loaded successfully`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'loadNamespaceMetadata', notify);
    throw error;
  }
}

async function createNamespace(
  id: string,
  namespace: Namespace,
  notify?: boolean,
  properties?: Record<string, string>,
) {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.createNamespace({
      client,
      path: {
        prefix: id,
      },
      body: {
        namespace,
        ...(properties && Object.keys(properties).length > 0 ? { properties } : {}),
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('createNamespace', `Namespace '${namespace.join('.')}' created`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'createNamespace', notify);
    throw error;
  }
}

async function updateNamespaceProperties(
  id: string,
  namespace: string,
  updates?: Record<string, string>,
  removals?: string[],
  notify?: boolean,
) {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.updateProperties({
      client,
      path: {
        prefix: id,
        namespace,
      },
      body: {
        ...(updates && Object.keys(updates).length > 0 ? { updates } : {}),
        ...(removals && removals.length > 0 ? { removals } : {}),
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'updateNamespaceProperties',
        `Namespace properties updated successfully`,
        notify,
      );
    }
    return data;
  } catch (error: any) {
    handleError(error, 'updateNamespaceProperties', notify);
    throw error;
  }
}

async function updateTableProperties(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  updates?: Record<string, string>,
  removals?: string[],
  notify?: boolean,
) {
  try {
    const client = iceClient.client;
    const tableUpdates: any[] = [];

    if (updates && Object.keys(updates).length > 0) {
      tableUpdates.push({ action: 'set-properties', updates });
    }
    if (removals && removals.length > 0) {
      tableUpdates.push({ action: 'remove-properties', removals });
    }

    const { data, error } = await ice.updateTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
      body: {
        requirements: [],
        updates: tableUpdates,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('updateTableProperties', `Table properties updated successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'updateTableProperties', notify);
    throw error;
  }
}

async function updateViewProperties(
  warehouseId: string,
  namespacePath: string,
  viewName: string,
  updates?: Record<string, string>,
  removals?: string[],
  notify?: boolean,
) {
  try {
    const client = iceClient.client;
    const viewUpdates: any[] = [];

    if (updates && Object.keys(updates).length > 0) {
      viewUpdates.push({ action: 'set-properties', updates });
    }
    if (removals && removals.length > 0) {
      viewUpdates.push({ action: 'remove-properties', removals });
    }

    const { data, error } = await ice.replaceView({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        view: viewName,
      },
      body: {
        updates: viewUpdates,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('updateViewProperties', `View properties updated successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'updateViewProperties', notify);
    throw error;
  }
}

async function createBranch(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  branchName: string,
  snapshotId: number | string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    // Snapshot IDs are int64 — use JSONBig to serialize as raw numbers.
    const JSONBigNative = JSONBig();
    const snapshotIdBig = JSONBigNative.parse(String(snapshotId));

    const body = {
      requirements: [],
      updates: [
        {
          action: 'set-snapshot-ref',
          'ref-name': branchName,
          type: 'branch',
          'snapshot-id': snapshotIdBig,
        },
      ],
    };

    const bodyJson = JSONBigNative.stringify(body);

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: bodyJson,
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('createBranch', `Branch '${branchName}' created successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'createBranch', notify);
    throw error;
  }
}

async function renameBranch(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  oldBranchName: string,
  newBranchName: string,
  snapshotId: number | string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    // Snapshot IDs are int64 — use JSONBig to serialize as raw numbers.
    const JSONBigNative = JSONBig();
    const snapshotIdBig = JSONBigNative.parse(String(snapshotId));

    // Atomic: create new ref + remove old ref in one updateTable call
    const body = {
      requirements: [
        {
          type: 'assert-ref-snapshot-id',
          ref: oldBranchName,
          'snapshot-id': snapshotIdBig,
        },
      ],
      updates: [
        {
          action: 'set-snapshot-ref',
          'ref-name': newBranchName,
          type: 'branch',
          'snapshot-id': snapshotIdBig,
        },
        {
          action: 'remove-snapshot-ref',
          'ref-name': oldBranchName,
        },
      ],
    };

    const bodyJson = JSONBigNative.stringify(body);

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: bodyJson,
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess(
        'renameBranch',
        `Branch '${oldBranchName}' renamed to '${newBranchName}'`,
        notify,
      );
    }
    return data;
  } catch (error: any) {
    handleError(error, 'renameBranch', notify);
    throw error;
  }
}

async function deleteBranch(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  branchName: string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const body = {
      requirements: [],
      updates: [{ action: 'remove-snapshot-ref', 'ref-name': branchName }],
    };

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('deleteBranch', `Branch '${branchName}' deleted successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'deleteBranch', notify);
    throw error;
  }
}

async function createTag(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  tagName: string,
  snapshotId: number | string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const JSONBigNative = JSONBig();
    const snapshotIdBig = JSONBigNative.parse(String(snapshotId));

    const body = {
      requirements: [],
      updates: [
        {
          action: 'set-snapshot-ref',
          'ref-name': tagName,
          type: 'tag',
          'snapshot-id': snapshotIdBig,
        },
      ],
    };

    const bodyJson = JSONBigNative.stringify(body);

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: bodyJson,
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('createTag', `Tag '${tagName}' created successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'createTag', notify);
    throw error;
  }
}

async function renameTag(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  oldTagName: string,
  newTagName: string,
  snapshotId: number | string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const JSONBigNative = JSONBig();
    const snapshotIdBig = JSONBigNative.parse(String(snapshotId));

    const body = {
      requirements: [
        {
          type: 'assert-ref-snapshot-id',
          ref: oldTagName,
          'snapshot-id': snapshotIdBig,
        },
      ],
      updates: [
        {
          action: 'set-snapshot-ref',
          'ref-name': newTagName,
          type: 'tag',
          'snapshot-id': snapshotIdBig,
        },
        {
          action: 'remove-snapshot-ref',
          'ref-name': oldTagName,
        },
      ],
    };

    const bodyJson = JSONBigNative.stringify(body);

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: bodyJson,
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('renameTag', `Tag '${oldTagName}' renamed to '${newTagName}'`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'renameTag', notify);
    throw error;
  }
}

async function deleteTag(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  tagName: string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const body = {
      requirements: [],
      updates: [{ action: 'remove-snapshot-ref', 'ref-name': tagName }],
    };

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('deleteTag', `Tag '${tagName}' deleted successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'deleteTag', notify);
    throw error;
  }
}

async function rollbackBranch(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  branchName: string,
  targetSnapshotId: number | string,
  currentSnapshotId?: number | string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    // Snapshot IDs are int64 values that exceed Number.MAX_SAFE_INTEGER.
    // They arrive as strings from json-bigint (storeAsString: true).
    // Use JSONBig to serialize them back as raw JSON numbers (unquoted).
    const JSONBigNative = JSONBig();
    const targetIdBig = JSONBigNative.parse(String(targetSnapshotId));

    const requirements: any[] = [];
    if (currentSnapshotId !== undefined) {
      const currentIdBig = JSONBigNative.parse(String(currentSnapshotId));
      requirements.push({
        type: 'assert-ref-snapshot-id',
        ref: branchName,
        'snapshot-id': currentIdBig,
      });
    }

    const body = {
      requirements,
      updates: [
        {
          action: 'set-snapshot-ref',
          'ref-name': branchName,
          type: 'branch',
          'snapshot-id': targetIdBig,
        },
      ],
    };

    const bodyJson = JSONBigNative.stringify(body);

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: bodyJson,
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(await response.text());

    if (notify) {
      handleSuccess('rollbackBranch', `Branch '${branchName}' rolled back successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'rollbackBranch', notify);
    throw error;
  }
}

async function dropNamespace(id: string, ns: string, options?: NamespaceAction, notify?: boolean) {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.dropNamespace({
      client,
      path: {
        prefix: id,
        namespace: ns,
      },
      query: options as { force?: boolean; recursive?: boolean; purge?: boolean } | undefined,
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('dropNamespace', `Namespace '${ns}' deleted successfully`, notify);
    }

    return data;
  } catch (error: any) {
    console.error('Failed to drop namespace', error);
    handleError(error, 'dropNamespace', notify);
    throw error;
  }
}

async function getNamespaceById(
  namespaceId: string,
  notify?: boolean,
): Promise<GetNamespaceAuthPropertiesResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getNamespaceById({
      client,

      path: {
        namespace_id: namespaceId,
      },
    });
    if (error) throw error;

    const result = data as GetNamespaceAuthPropertiesResponse;
    if (notify) {
      handleSuccess('getNamespaceById', `Namespace properties loaded successfully`, notify);
    }
    return result;
  } catch (error) {
    handleError(error, 'getNamespaceById', notify);
    throw error;
  }
}

async function getNamespaceProtection(
  warehouseId: string,
  namespaceId: string,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getNamespaceProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        namespace_id: namespaceId,
      },
    });
    if (error) throw error;

    const result = data as GetNamespaceProtectionResponse;
    if (notify) {
      handleSuccess(
        'getNamespaceProtection',
        'Namespace protection status loaded successfully',
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'getNamespaceProtection', notify);
    throw error;
  }
}

async function setNamespaceProtection(
  warehouseId: string,
  namespaceId: string,
  protected_state: boolean,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.setNamespaceProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        namespace_id: namespaceId,
      },
      body: {
        protected: protected_state,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setNamespaceProtection',
        `Namespace protection ${protected_state ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return data;
  } catch (error) {
    handleError(error, 'setNamespaceProtection', notify);
    throw error;
  }
}

/**
 * Re-parents and/or renames a namespace in one call.
 *
 * `destination` is the full new path, its last element the new name, so moving
 * to the warehouse root is a single-element array. A destination equal to the
 * current path is a no-op the server answers 200, which makes a retry safe.
 *
 * Refused for namespaces that contain child namespaces, across warehouses, and
 * for storage layouts that derive physical paths from namespace names or from
 * the hierarchy — not because existing data would move (a namespace's location
 * is frozen at creation) but because namespaces created afterwards would render
 * their path from the new chain and land outside this one.
 * `force` covers only the protected-namespace case.
 */
async function moveNamespace(
  warehouseId: string,
  namespaceId: string,
  destination: string[],
  force?: boolean,
  notify?: boolean,
): Promise<MoveNamespaceResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.moveNamespace({
      client,

      path: {
        warehouse_id: warehouseId,
        namespace_id: namespaceId,
      },
      body: {
        destination,
        ...(force ? { force: true } : {}),
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('moveNamespace', `Namespace moved to ${destination.join('.')}`, notify);
    }
    return data as MoveNamespaceResponse;
  } catch (error) {
    handleError(error, 'moveNamespace', notify);
    throw error;
  }
}

// Table
async function listTables(
  id: string,
  ns?: string,
  pageToken?: PageToken,
  notify?: boolean,
  pageSize: number = 1000,
): Promise<ListTablesResponse> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.listTables({
      client,
      path: {
        prefix: id,
        namespace: ns ?? '',
      },
      query: { pageToken: pageToken || undefined, pageSize },
    });
    if (error) throw error;

    const result = data as ListTablesResponse;
    if (notify) {
      handleSuccess(
        'listTables',
        `${result.identifiers?.length || 0} table(s) loaded successfully`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'listTables', notify);
    throw error;
  }
}

async function listGenericTables(
  warehouseId: string,
  namespacePath: string,
  pageToken?: string,
  notify?: boolean,
  pageSize: number = 1000,
): Promise<ListGenericTablesResponse> {
  try {
    init();
    const client = gtClient.client;
    const { data, error } = await gt.listGenericTables({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
      },
      query: { pageToken: pageToken || undefined, pageSize },
    });
    if (error) throw error;

    const result = (data ?? { identifiers: [] }) as ListGenericTablesResponse;
    if (notify) {
      handleSuccess(
        'listGenericTables',
        `${result.identifiers?.length || 0} generic table(s) loaded successfully`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'listGenericTables', notify);
    throw error;
  }
}

async function loadGenericTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
): Promise<LoadGenericTableResponse> {
  try {
    init();
    const client = gtClient.client;
    const { data, error } = await gt.loadGenericTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('loadGenericTable', `Generic table '${tableName}' loaded successfully`, notify);
    }
    return data as LoadGenericTableResponse;
  } catch (error: any) {
    handleError(error, 'loadGenericTable', notify);
    throw error;
  }
}

async function loadGenericTableCredentials(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
): Promise<LoadGenericTableCredentialsResponse> {
  try {
    init();
    const client = gtClient.client;
    const { data, error } = await gt.loadGenericTableCredentials({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'loadGenericTableCredentials',
        'Generic table credentials loaded successfully',
        notify,
      );
    }
    return data as LoadGenericTableCredentialsResponse;
  } catch (error: any) {
    handleError(error, 'loadGenericTableCredentials', notify);
    throw error;
  }
}

async function createGenericTable(
  warehouseId: string,
  namespacePath: string,
  body: CreateGenericTableRequest,
  notify?: boolean,
): Promise<LoadGenericTableResponse> {
  try {
    init();
    const client = gtClient.client;
    const { data, error } = await gt.createGenericTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
      },
      body,
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'createGenericTable',
        `Generic table '${body.name}' created successfully`,
        notify,
      );
    }
    return data as LoadGenericTableResponse;
  } catch (error: any) {
    handleError(error, 'createGenericTable', notify);
    throw error;
  }
}

/**
 * Drops a generic table with the purge and force choices made in the dialog.
 * Without `purgeRequested` the server deletes the files, so the caller always
 * says what it wants.
 */
async function dropGenericTableWithOptions(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  options: { purgeRequested: boolean; force?: boolean },
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = gtClient.client;
    const { error } = await gt.dropGenericTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
      query: { purgeRequested: options.purgeRequested, force: options.force ?? false },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'dropGenericTable',
        `Generic table '${tableName}' deleted successfully`,
        notify,
      );
    }
    return true;
  } catch (error: any) {
    handleError(error, 'dropGenericTable', notify);
    throw error;
  }
}

async function dropGenericTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = gtClient.client;
    const { error } = await gt.dropGenericTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'dropGenericTable',
        `Generic table '${tableName}' deleted successfully`,
        notify,
      );
    }
    return true;
  } catch (error: any) {
    handleError(error, 'dropGenericTable', notify);
    throw error;
  }
}

async function renameGenericTable(
  warehouseId: string,
  sourceNamespace: string,
  sourceName: string,
  destNamespace: string,
  destName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const client = gtClient.client;
    const { error } = await gt.renameGenericTable({
      client,
      path: { prefix: warehouseId },
      body: {
        source: {
          namespace: normalizeNamespacePath(sourceNamespace).split('\x1f'),
          name: sourceName,
        },
        destination: {
          namespace: normalizeNamespacePath(destNamespace).split('\x1f'),
          name: destName,
        },
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('renameGenericTable', `Generic table renamed to '${destName}'`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'renameGenericTable', notify);
    throw error;
  }
}

/**
 * Create an Iceberg table through the catalog.
 *
 * The catalog writes the metadata itself, so this needs no storage credentials
 * in the browser — unlike creating through DuckDB, which additionally requires
 * vended credentials, bucket CORS and a working WASM engine.
 *
 * `properties` is how the format version is chosen (`format-version: '3'`);
 * omitting `location` lets the warehouse apply its own layout rules.
 *
 * Raw fetch rather than the generated SDK: the response is table metadata,
 * which carries i64 fields that `response.json()` would silently round.
 */
async function createIcebergTable(
  warehouseId: string,
  namespacePath: string,
  request: {
    name: string;
    schema: Record<string, any>;
    properties?: Record<string, string>;
  },
  notify?: boolean,
): Promise<any> {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        body: JSON.stringify(request),
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }
      throw { error: { code: response.status, message: errorMessage, type: 'FetchError' } };
    }

    const data = JSONBig({ storeAsString: true }).parse(await response.text());

    if (notify) {
      handleSuccess('createIcebergTable', `Table '${request.name}' created successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'createIcebergTable', notify);
    throw error;
  }
}

async function loadTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
): Promise<LoadTableResultWritable> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.loadTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
    });
    if (error) throw error;

    const result = data as LoadTableResultWritable;
    if (notify) {
      handleSuccess('loadTable', `Table '${tableName}' loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'loadTable', notify);
    throw error;
  }
}

async function loadTableCustomized(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'GET',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
        },
        // Never serve a 304-revalidated response: the vended storage credentials
        // in the body expire (~1h), and a cached body returns stale/expired creds.
        cache: 'no-store',
      },
    );

    if (!response.ok) {
      // Create a proper error object that matches the API client format
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;

      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        // If response body is not JSON, use the text or status text
        errorMessage = errorBody || response.statusText;
      }

      throw {
        error: {
          code: response.status,
          message: errorMessage,
          type: 'FetchError',
        },
      };
    }
    const textData = await response.text();
    const JSONBigString = JSONBig({ storeAsString: true });
    const data = JSONBigString.parse(textData);
    // const data = JSON.parse(textData, (key, value) => {
    //   // If the value is a large number (potentially snapshot-id), convert it to BigInt
    //   if (typeof value === 'number' && value > Number.MAX_SAFE_INTEGER) {

    //     return String(BigInt(value)); // Convert to BigInt to preserve precision
    //   }
    //   return value;
    // });

    if (notify) {
      handleSuccess(
        'loadTableCustomized',
        `Table '${tableName}' (customized) loaded successfully`,
        notify,
      );
    }
    return data;
  } catch (error: any) {
    handleError(error, 'loadTableCustomized', notify);
    throw error;
  }
}

/**
 * `loadTable` asking for vended storage credentials — the request DuckDB itself
 * makes before a scan.
 *
 * Separate from `loadTableCustomized` (which asks for none) because the answer is
 * the only reliable way to know whether this caller may read the table's data:
 * Lakekeeper returns the metadata to anyone with `get_metadata`, but attaches
 * `storage-credentials` only for a caller with data access. Asking the catalog's
 * permission endpoint instead would be a second opinion on the same question, and
 * one DuckDB does not consult.
 *
 * Returns the parsed body (json-bigint, so snapshot IDs survive) — inspect
 * `storage-credentials` / `config` on it to see whether anything was vended.
 */
async function loadTableVendedCredentials(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  notify?: boolean,
) {
  try {
    const userStore = useUserStore();
    const accessToken = userStore.user.access_token;

    const response = await fetch(
      `${icebergCatalogUrlSuffixed()}v1/${encodeURIComponent(warehouseId)}/namespaces/${encodeURIComponent(normalizeNamespacePath(namespacePath))}/tables/${encodeURIComponent(tableName)}`,
      {
        method: 'GET',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${accessToken}`,
          ...projectHeader(),
          // Without this the catalog vends nothing to anyone, and a missing
          // credential would say nothing about this caller's rights.
          'x-iceberg-access-delegation': 'vended-credentials',
        },
        // Never serve a 304-revalidated response: the vended storage credentials
        // in the body expire (~1h), and a cached body returns stale/expired creds.
        cache: 'no-store',
      },
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      let errorMessage = response.statusText;

      try {
        const errorJson = JSON.parse(errorBody);
        errorMessage = errorJson.message || errorJson.error?.message || response.statusText;
      } catch {
        errorMessage = errorBody || response.statusText;
      }

      throw {
        error: {
          code: response.status,
          message: errorMessage,
          type: 'FetchError',
        },
      };
    }

    const data = JSONBig({ storeAsString: true }).parse(await response.text());

    if (notify) {
      handleSuccess(
        'loadTableVendedCredentials',
        `Table '${tableName}' loaded successfully`,
        notify,
      );
    }
    return data;
  } catch (error: any) {
    handleError(error, 'loadTableVendedCredentials', notify);
    throw error;
  }
}

async function dropTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  options?: { purgeRequested?: boolean; force?: boolean } | undefined,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const { error } = await ice.dropTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        table: tableName,
      },
      query: options,
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('dropTable', `Table '${tableName}' deleted successfully`, notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'dropTable', notify);
    throw error;
  }
}

async function renameTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  newName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const ns = normalizeNamespacePath(namespacePath).split('\x1F');
    const { error } = await ice.renameTable({
      client,
      path: { prefix: warehouseId },
      body: {
        source: { namespace: ns, name: tableName },
        destination: { namespace: ns, name: newName },
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('renameTable', `Table renamed to '${newName}'`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'renameTable', notify);
    throw error;
  }
}

// Moving a tabular is the same Iceberg call as renaming it, with a different
// destination namespace — but a different authorization: `move` on the tabular
// and `accept_moved_tabular` on the destination, where a rename asks neither.
// Separate wrappers rather than a destination argument on `renameTable`, so the
// in-place rename every list row uses keeps its signature.
async function moveTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  destinationNamespace: string[],
  newName?: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const source = normalizeNamespacePath(namespacePath).split('\x1F');
    const { error } = await ice.renameTable({
      client,
      path: { prefix: warehouseId },
      body: {
        source: { namespace: source, name: tableName },
        destination: { namespace: destinationNamespace, name: newName || tableName },
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('moveTable', `Table moved to '${destinationNamespace.join('.')}'`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'moveTable', notify);
    throw error;
  }
}

async function moveView(
  warehouseId: string,
  namespacePath: string,
  viewName: string,
  destinationNamespace: string[],
  newName?: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const source = normalizeNamespacePath(namespacePath).split('\x1F');
    const { error } = await ice.renameView({
      client,
      path: { prefix: warehouseId },
      body: {
        source: { namespace: source, name: viewName },
        destination: { namespace: destinationNamespace, name: newName || viewName },
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('moveView', `View moved to '${destinationNamespace.join('.')}'`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'moveView', notify);
    throw error;
  }
}

async function renameView(
  warehouseId: string,
  namespacePath: string,
  viewName: string,
  newName: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const ns = normalizeNamespacePath(namespacePath).split('\x1F');
    const { error } = await ice.renameView({
      client,
      path: { prefix: warehouseId },
      body: {
        source: { namespace: ns, name: viewName },
        destination: { namespace: ns, name: newName },
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('renameView', `View renamed to '${newName}'`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'renameView', notify);
    throw error;
  }
}

async function registerTable(
  warehouseId: string,
  namespacePath: string,
  tableName: string,
  metadataLocation: string,
  overwrite?: boolean,
  notify?: boolean,
): Promise<boolean> {
  try {
    const client = iceClient.client;
    const { error } = await ice.registerTable({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
      },
      body: {
        name: tableName,
        'metadata-location': metadataLocation,
        overwrite: overwrite || false,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('registerTable', `Table '${tableName}' registered successfully`, notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'registerTable', notify);
    throw error;
  }
}

async function getTableProtection(
  warehouseId: string,
  tableId: string,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getTableProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
      },
    });
    if (error) throw error;

    const result = data as GetNamespaceProtectionResponse;
    if (notify) {
      handleSuccess('getTableProtection', 'Table protection status loaded successfully', notify);
    }
    return result;
  } catch (error) {
    handleError(error, 'getTableProtection', notify);
    throw error;
  }
}

async function setTableProtection(
  warehouseId: string,
  tableId: string,
  protected_state: boolean,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.setTableProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        table_id: tableId,
      },
      body: {
        protected: protected_state,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setTableProtection',
        `Table protection ${protected_state ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return data;
  } catch (error) {
    handleError(error, 'setTableProtection', notify);
    throw error;
  }
}

async function getGenericTableProtection(
  warehouseId: string,
  genericTableId: string,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getGenericTableProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        generic_table_id: genericTableId,
      },
    });
    if (error) throw error;

    const result = data as GetNamespaceProtectionResponse;
    if (notify) {
      handleSuccess(
        'getGenericTableProtection',
        'Generic table protection status loaded successfully',
        notify,
      );
    }
    return result;
  } catch (error) {
    handleError(error, 'getGenericTableProtection', notify);
    throw error;
  }
}

async function setGenericTableProtection(
  warehouseId: string,
  genericTableId: string,
  protected_state: boolean,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.setGenericTableProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        generic_table_id: genericTableId,
      },
      body: {
        protected: protected_state,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setGenericTableProtection',
        `Generic table protection ${protected_state ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return data;
  } catch (error) {
    handleError(error, 'setGenericTableProtection', notify);
    throw error;
  }
}

// View
async function listViews(
  id: string,
  ns?: string,
  page_token?: PageToken,
  notify?: boolean,
  pageSize: number = 1000,
): Promise<ListTablesResponse> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.listViews({
      client,
      path: {
        prefix: id,
        namespace: ns ?? '',
      },
      query: { pageToken: page_token || '', pageSize },
    });
    if (error) throw error;

    const result = data as ListTablesResponse;
    if (notify) {
      handleSuccess(
        'listViews',
        `${result.identifiers?.length || 0} view(s) loaded successfully`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'loadView', notify);
    throw error;
  }
}

async function loadView(
  warehouseId: string,
  namespacePath: string,
  viewName: string,
  notify?: boolean,
): Promise<LoadViewResultWritable> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.loadView({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        view: viewName,
      },
    });
    if (error) throw error;

    const result = data as LoadViewResultWritable;
    if (notify) {
      handleSuccess('loadView', `View '${viewName}' loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'loadView', notify);
    throw error;
  }
}

async function dropView(
  warehouseId: string,
  namespacePath: string,
  viewName: string,
  options?: { force?: boolean } | undefined,
  notify?: boolean,
) {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.dropView({
      client,
      path: {
        prefix: warehouseId,
        namespace: normalizeNamespacePath(namespacePath),
        view: viewName,
      },
      query: options,
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('dropView', `View '${viewName}' deleted successfully`, notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'dropView', notify);
    throw error;
  }
}

async function getViewProtection(
  warehouseId: string,
  viewId: string,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getViewProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        view_id: viewId,
      },
    });
    if (error) throw error;

    const result = data as GetNamespaceProtectionResponse;
    if (notify) {
      handleSuccess('getViewProtection', 'View protection status loaded successfully', notify);
    }
    return result;
  } catch (error) {
    handleError(error, 'getViewProtection');
    throw error;
  }
}

async function setViewProtection(
  warehouseId: string,
  viewId: string,
  protected_state: boolean,
  notify?: boolean,
): Promise<ProtectionResponse> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.setViewProtection({
      client,

      path: {
        warehouse_id: warehouseId,
        view_id: viewId,
      },
      body: {
        protected: protected_state,
      },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setViewProtection',
        `View protection ${protected_state ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return data;
  } catch (error) {
    handleError(error, 'setViewProtection');
    throw error;
  }
}

// Tabular
async function undropTabular(
  warehouseId: string,
  id: string,
  type: 'table' | 'view' | 'generic-table',
  notify?: boolean,
) {
  try {
    const client = mngClient.client;
    const { error } = await mng.undropTabulars({
      client,
      body: { targets: [{ id, type }] },
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'undropTabular',
        `${type.charAt(0).toUpperCase() + type.slice(1)} restored successfully`,
        notify,
      );
    }
  } catch (error: any) {
    handleError(error, 'undropTabular');
    throw error;
  }
}

// Assignments - OpenFGA ONLY
// These endpoints ONLY work with OpenFGA authorization backend
async function getWarehouseAssignmentsById(
  warehouseId: string,
  notify?: boolean,
): Promise<WarehouseAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getWarehouseAssignmentsById({
      client,
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    const result = (data ?? {}).assignments as WarehouseAssignment[];
    if (notify) {
      handleSuccess(
        'getWarehouseAssignmentsById',
        `${result.length} warehouse assignment(s) loaded`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'getWarehouseAssignmentsById');
    throw error;
  }
}

async function updateWarehouseAssignmentsById(
  warehouseId: string,
  deletes: WarehouseAssignment[],
  writes: WarehouseAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update warehouse assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateWarehouseAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'updateWarehouseAssignmentsById',
        'Warehouse assignments updated successfully',
        notify,
      );
    }
    return true;
  } catch (error: any) {
    handleError(error, 'updateWarehouseAssignmentsById');
    throw error;
  }
}

async function setWarehouseManagedAccess(
  warehouseId: string,
  managedAccess: boolean,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.setWarehouseManagedAccess({
      client,
      body: { 'managed-access': managedAccess },
      path: {
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setWarehouseManagedAccess',
        `Warehouse managed access ${managedAccess ? 'enabled' : 'disabled'}`,
        notify,
      );
    }
    return true;
  } catch (error: any) {
    handleError(error, 'setWarehouseManagedAccess');
    throw error;
  }
}

async function getRoleAssignmentsById(roleId: string): Promise<RoleAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getRoleAssignmentsById({
      client,
      path: {
        role_id: roleId,
      },
    });

    if (error) throw error;

    return ((data ?? {}).assignments as RoleAssignment[]) ?? [];
  } catch (error: any) {
    handleError(error, 'getRoleAssignmentsById');
    throw error;
  }
}

async function updateRoleAssignmentsById(
  roleId: string,
  deletes: RoleAssignment[],
  writes: RoleAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update role assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateRoleAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        role_id: roleId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateRoleAssignmentsById', 'Role assignments updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateRoleAssignmentsById');
    throw error;
  }
}

async function getServerAssignments(): Promise<ServerAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getServerAssignments({
      client,
    });

    if (error) throw error;

    const assignments = ((data ?? {}).assignments as ServerAssignment[]) ?? [];
    return assignments;
  } catch (error: any) {
    handleError(error, 'getServerAssignments');
    throw error;
  }
}

async function updateServerAssignments(
  deletes: ServerAssignment[],
  writes: ServerAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update server assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateServerAssignments({
      client,
      body: { deletes, writes },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateServerAssignments', 'Server assignments updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateServerAssignments');
    throw error;
  }
}

async function getProjectAssignments(): Promise<ProjectAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getProjectAssignments({
      client,
    });

    if (error) throw error;

    const assignments = ((data ?? {}).assignments as ProjectAssignment[]) ?? [];
    return assignments;
  } catch (error: any) {
    handleError(error, 'getProjectAssignments');
    throw error;
  }
}

async function updateProjectAssignments(
  deletes: ProjectAssignment[],
  writes: ProjectAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update project assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateProjectAssignments({
      client,
      body: { deletes, writes },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateProjectAssignments', 'Project assignments updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateProjectAssignments');
    throw error;
  }
}

async function getNamespaceAssignmentsById(namespaceId: string): Promise<NamespaceAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getNamespaceAssignmentsById({
      client,
      path: {
        namespace_id: namespaceId,
      },
    });

    if (error) throw error;

    const assignments = ((data ?? {}).assignments as NamespaceAssignment[]) ?? [];
    return assignments;
  } catch (error: any) {
    handleError(error, 'getNamespaceAssignmentsById');
    throw error;
  }
}

async function updateNamespaceAssignmentsById(
  namespaceId: string,
  deletes: NamespaceAssignment[],
  writes: NamespaceAssignment[],
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update namespace assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateNamespaceAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        namespace_id: namespaceId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'updateNamespaceAssignmentsById',
        'Namespace assignments updated successfully',
        notify,
      );
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateNamespaceAssignmentsById');
    throw error;
  }
}

async function setNamespaceManagedAccess(
  namespaceId: string,
  managedAccess: boolean,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.setNamespaceManagedAccess({
      client,
      body: { 'managed-access': managedAccess },
      path: {
        namespace_id: namespaceId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setNamespaceManagedAccess',
        `Namespace managed access ${managedAccess ? 'enabled' : 'disabled'}`,
        notify,
      );
    }

    return true;
  } catch (error: any) {
    handleError(error, 'setNamespaceManagedAccess', notify);
    throw error;
  }
}

async function getTableAssignmentsById(
  tableId: string,
  warehouseId: string,
): Promise<TableAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getTableAssignmentsById({
      client,
      path: {
        table_id: tableId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    const assignments = ((data ?? {}).assignments as TableAssignment[]) ?? [];
    return assignments;
  } catch (error: any) {
    handleError(error, 'getTableAssignmentsById');
    throw error;
  }
}

async function updateTableAssignmentsById(
  tableId: string,
  deletes: TableAssignment[],
  writes: TableAssignment[],
  warehouseId: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update table assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateTableAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        table_id: tableId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateTableAssignmentsById', 'Table assignments updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateTableAssignmentsById');
    throw error;
  }
}

async function getViewAssignmentsById(
  viewId: string,
  warehouseId: string,
): Promise<ViewAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getViewAssignmentsById({
      client,
      path: {
        view_id: viewId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    return ((data ?? {}).assignments as ViewAssignment[]) ?? [];
  } catch (error: any) {
    handleError(error, 'getViewAssignmentsById');
    throw error;
  }
}

async function updateViewAssignmentsById(
  viewId: string,
  deletes: ViewAssignment[],
  writes: ViewAssignment[],
  warehouseId: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    // Assignments are OpenFGA-only feature
    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update view assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateViewAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        view_id: viewId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateViewAssignmentsById', 'View assignments updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateViewAssignmentsById');
    throw error;
  }
}

async function getGenericTableAssignmentsById(
  genericTableId: string,
  warehouseId: string,
): Promise<GenericTableAssignment[]> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) return [];

    init();

    const client = mngClient.client;
    const { data, error } = await mng.getGenericTableAssignmentsById({
      client,
      path: {
        generic_table_id: genericTableId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    return ((data ?? {}).assignments as GenericTableAssignment[]) ?? [];
  } catch (error: any) {
    handleError(error, 'getGenericTableAssignmentsById');
    throw error;
  }
}

async function updateGenericTableAssignmentsById(
  genericTableId: string,
  deletes: GenericTableAssignment[],
  writes: GenericTableAssignment[],
  warehouseId: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    const visual = useVisualStore();
    const serverInfo = visual.getServerInfo();

    if (!appConfig.enabledAuthentication || !isOpenFGABackend(serverInfo)) {
      console.warn('Cannot update generic table assignments: OpenFGA backend is required');
      return false;
    }

    init();

    const client = mngClient.client;

    const { error } = await mng.updateGenericTableAssignmentsById({
      client,
      body: { deletes, writes },
      path: {
        generic_table_id: genericTableId,
        warehouse_id: warehouseId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'updateGenericTableAssignmentsById',
        'Generic table assignments updated successfully',
        notify,
      );
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateGenericTableAssignmentsById');
    throw error;
  }
}

// User
async function createUser(notify?: boolean) {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.createUser({
      client,
      body: { 'update-if-exists': true },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('createUser', 'User created successfully', notify);
    }
    return data;
  } catch (error: any) {
    // A 403 here means the user has no access to this instance — that case is handled
    // by routing to the No-Access page, so don't show a snackbar for it. Still surface
    // other (e.g. 5xx) failures.
    handleError(error, 'createUser', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function whoAmI(notify?: boolean) {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.whoami({
      client,
    });
    if (error) throw error;

    // Surface instance-admin status for managed-by controls (lakekeeper#1828).
    try {
      useUserStore().isInstanceAdmin = (data as any)?.['is-instance-admin'] === true;
      useUserStore().principalId = (data as any)?.id ?? null;
    } catch {
      /* store not active in this context */
    }

    if (notify) {
      handleSuccess('whoAmI', 'User identity retrieved successfully', notify);
    }
    return data;
  } catch (error: any) {
    handleError(error, 'whoAmI');
    throw error;
  }
}

async function searchUser(search: string, notify?: boolean): Promise<User[]> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.searchUser({
      client,
      body: { search },
    });

    if (error) throw error;

    const result = ((data as SearchUserResponse) ?? []).users as User[];
    if (notify) {
      handleSuccess('searchUser', `Found ${result.length} user(s) matching '${search}'`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'searchUser');
    throw error;
  }
}

async function searchTabular(
  warehouseId: string,
  request: SearchTabularRequest,
  notify?: boolean,
): Promise<SearchTabularResponse> {
  try {
    init();

    const client = mngClient.client;
    const { data, error } = await mng.searchTabular({
      client,
      path: {
        warehouse_id: warehouseId,
      },
      body: { search: request.search || '', ...request },
    });
    if (error) throw error;

    const result = (data as SearchTabularResponse) ?? { tabulars: [] };
    if (notify) {
      handleSuccess(
        'searchTabular',
        `Found ${result.tabulars?.length || 0} tabular(s) matching search criteria`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'searchTabular');
    throw error;
  }
}

/**
 * `searchTabular` without the snackbar: for a caller that says a refusal or a
 * failure beside its own field (the warehouse search). A 401 still goes
 * through the shared login handling.
 */
async function searchTabularQuiet(
  warehouseId: string,
  request: SearchTabularRequest,
): Promise<SearchTabularResponse> {
  try {
    init();
    const { data, error } = await mng.searchTabular({
      client: mngClient.client,
      path: { warehouse_id: warehouseId },
      body: { search: request.search || '' },
    });
    if (error) throw error;
    return (data as SearchTabularResponse) ?? { tabulars: [] };
  } catch (error: any) {
    handleError(error, 'searchTabular', false);
    throw error;
  }
}

async function getUser(userId: string, notify?: boolean): Promise<User> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getUser({
      client,
      path: {
        user_id: userId,
      },
    });

    if (error) throw error;

    const result = data as User;
    if (notify) {
      handleSuccess('getUser', `User '${result.name || userId}' loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'getUser');
    throw error;
  }
}

async function deleteUser(userId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.deleteUser({
      client,
      path: {
        user_id: userId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('deleteUser', `User deleted successfully`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'deleteUser', notify);
    throw error;
  }
}

async function listUser(
  pageToken?: string,
  pageSize?: number,
  notify?: boolean,
): Promise<{ users: User[]; 'next-page-token'?: string }> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.listUser({
      client,
      query: {
        pageToken: pageToken || undefined,
        pageSize: pageSize || 50,
      },
    });

    if (error) throw error;

    const result = {
      users: data?.users as User[],
      'next-page-token': data?.['next-page-token'] || undefined,
    };
    if (notify) {
      handleSuccess('listUser', `${result.users?.length || 0} user(s) loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'listUser');
    throw error;
  }
}

async function updateUserById(name: string, userId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.updateUser({
      client,
      body: {
        name,
        'user-type': 'application',
      },
      path: {
        user_id: userId,
      },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateUserById', `User '${name}' updated successfully`, notify);
    }
    return true;
  } catch (error: any) {
    handleError(error, 'updateUserById');
    throw error;
  }
}

// Roles
async function searchRole(
  searchRequest: string | { search: string; 'project-id'?: string },
  notify?: boolean,
): Promise<Role[]> {
  try {
    init();

    const visual = useVisualStore();
    const client = mngClient.client;

    // Handle both string (legacy) and object parameter formats
    let search: string;
    let projectId: string | undefined;

    if (typeof searchRequest === 'string') {
      search = searchRequest;
      projectId = visual.projectSelected['project-id'] || '';
    } else {
      search = searchRequest.search;
      projectId = searchRequest['project-id'] || visual.projectSelected['project-id'] || '';
    }

    const { data, error } = await mng.searchRole({
      client,
      body: {
        'project-id': projectId,
        search,
      },
    });

    if (error) throw error;

    const result = ((data as SearchRoleResponse) ?? []).roles as Role[];
    if (notify) {
      handleSuccess('searchRole', `Found ${result.length} role(s) matching '${search}'`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'searchRole');
    throw error;
  }
}

async function listRoles(
  pageSize?: number,
  pageToken?: string,
  notify?: boolean,
  providerIds?: string[],
  sourceIds?: string[],
): Promise<ListRolesResponse> {
  try {
    init();

    const client = mngClient.client;

    // Backend uses serde_qs-style query parsing: arrays must be encoded as
    // `key[]=value`. The SDK default emits `key=value`, which the backend
    // rejects as not-a-sequence. Override the serializer for this call.
    const qsArraySerializer = (q: Record<string, unknown>) => {
      const parts: string[] = [];
      for (const [k, v] of Object.entries(q)) {
        if (v === undefined || v === null) continue;
        if (Array.isArray(v)) {
          for (const item of v) {
            parts.push(`${encodeURIComponent(k)}%5B%5D=${encodeURIComponent(String(item))}`);
          }
        } else {
          parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
        }
      }
      return parts.join('&');
    };

    const { data, error } = await mng.listRoles({
      client,
      query: {
        pageSize,
        pageToken,
        ...(providerIds?.length ? { providerIds } : {}),
        ...(sourceIds?.length ? { sourceIds } : {}),
      },
      querySerializer: qsArraySerializer,
    });

    if (error) throw error;

    const result = (data as ListRolesResponse) ?? { roles: [] };
    if (notify) {
      handleSuccess(
        'listRoles',
        `${result.roles?.length || 0} role(s) loaded successfully`,
        notify,
      );
    }
    return result;
  } catch (error: any) {
    handleError(error, 'listRoles');
    throw error;
  }
}

// --- Role membership (lakekeeper#1829) --------------------------------------
async function listRoleMembers(roleId: string): Promise<ListRoleMembersResponse> {
  try {
    init();
    const { data, error } = await mng.listRoleMembers({
      client: mngClient.client,
      path: { role_id: roleId },
    });
    if (error) throw error;
    return (data as ListRoleMembersResponse) ?? { members: [] };
  } catch (error: any) {
    handleError(error, 'listRoleMembers');
    throw error;
  }
}

async function addRoleMembers(
  roleId: string,
  members: RoleMemberRef[],
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const { error } = await mng.addRoleMembers({
      client: mngClient.client,
      path: { role_id: roleId },
      body: { members },
    });
    if (error) throw error;
    if (notify) handleSuccess('addRoleMembers', `${members.length} member(s) added`, notify);
    return true;
  } catch (error: any) {
    handleError(error, 'addRoleMembers', notify);
    throw error;
  }
}

async function removeRoleMember(
  roleId: string,
  memberType: RoleMemberType,
  memberId: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const { error } = await mng.removeRoleMember({
      client: mngClient.client,
      path: { role_id: roleId, member_type: memberType, member_id: memberId },
    });
    if (error) throw error;
    if (notify) handleSuccess('removeRoleMember', 'Member removed', notify);
    return true;
  } catch (error: any) {
    handleError(error, 'removeRoleMember', notify);
    throw error;
  }
}

async function listRoleMemberOf(roleId: string): Promise<ListRoleMemberOfResponse> {
  try {
    init();
    const { data, error } = await mng.listRoleMemberOf({
      client: mngClient.client,
      path: { role_id: roleId },
    });
    if (error) throw error;
    return data as ListRoleMemberOfResponse;
  } catch (error: any) {
    handleError(error, 'listRoleMemberOf');
    throw error;
  }
}

/**
 * The role's members *and* the members of every role beneath it.
 *
 * The direct listing answers "who was assigned here"; this answers "who does
 * this role actually cover", which is the question a nested role hierarchy makes
 * hard. Catalog-managed assignments only: an authorizer that owns assignments
 * (OpenFGA) answers 501, so the refusal is not notified — the caller withdraws
 * the offer instead.
 */
async function listRoleTransitiveMembers(
  roleId: string,
  type?: 'user' | 'role',
): Promise<ListRoleMembersResponse> {
  try {
    init();
    const { data, error } = await mng.listRoleTransitiveMembers({
      client: mngClient.client,
      path: { role_id: roleId },
      query: { ...(type ? { type } : {}), pageSize: 1000 },
    });
    if (error) throw error;
    return (data as ListRoleMembersResponse) ?? { members: [] };
  } catch (error: any) {
    handleError(
      error,
      'listRoleTransitiveMembers',
      isNotImplementedError(error) ? false : undefined,
    );
    throw error;
  }
}

/** Every role this role belongs to, directly or through another role. */
async function listRoleTransitiveMemberOf(roleId: string): Promise<ListRoleMemberOfResponse> {
  try {
    init();
    const { data, error } = await mng.listRoleTransitiveMemberOf({
      client: mngClient.client,
      path: { role_id: roleId },
      query: { pageSize: 1000 },
    });
    if (error) throw error;
    return data as ListRoleMemberOfResponse;
  } catch (error: any) {
    handleError(
      error,
      'listRoleTransitiveMemberOf',
      isNotImplementedError(error) ? false : undefined,
    );
    throw error;
  }
}

/** Every role this user holds, directly or through another role. */
async function listUserTransitiveRoles(userId: string): Promise<ListUserRolesResponse> {
  try {
    init();
    const { data, error } = await mng.listUserTransitiveRoles({
      client: mngClient.client,
      path: { user_id: userId },
      query: { pageSize: 1000 },
    });
    if (error) throw error;
    return data as ListUserRolesResponse;
  } catch (error: any) {
    handleError(error, 'listUserTransitiveRoles', isNotImplementedError(error) ? false : undefined);
    throw error;
  }
}

async function listUserRoles(userId: string): Promise<ListUserRolesResponse> {
  try {
    init();
    const { data, error } = await mng.listUserRoles({
      client: mngClient.client,
      path: { user_id: userId },
    });
    if (error) throw error;
    return data as ListUserRolesResponse;
  } catch (error: any) {
    handleError(error, 'listUserRoles');
    throw error;
  }
}

// --- Warehouse managed-by (lakekeeper#1828) ---------------------------------
async function setWarehouseManagedBy(
  warehouseId: string,
  managedBy: ManagedBy,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();
    const { error } = await mng.setWarehouseManagedBy({
      client: mngClient.client,
      path: { warehouse_id: warehouseId },
      body: { 'managed-by': managedBy },
    });
    if (error) throw error;
    if (notify) handleSuccess('setWarehouseManagedBy', `Warehouse marked ${managedBy}`, notify);
    return true;
  } catch (error: any) {
    handleError(error, 'setWarehouseManagedBy', notify);
    throw error;
  }
}

async function getRole(roleId: string, notify?: boolean): Promise<Role> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getRole({
      client,
      path: { role_id: roleId },
    });

    if (error) throw error;

    const result = data as Role;
    if (notify) {
      handleSuccess('getRole', `Role '${result.name || roleId}' loaded successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'getRole');
    throw error;
  }
}

async function createRole(
  name: string,
  description?: string,
  notify?: boolean,
  providerId?: string | null,
  sourceId?: string | null,
): Promise<Role> {
  try {
    init();

    const client = mngClient.client;
    const visual = useVisualStore();

    const body: CreateRoleRequest = {
      name,
      description: description || '',
      'project-id': visual.projectSelected['project-id'],
      ...(providerId ? { 'provider-id': providerId } : {}),
      ...(sourceId ? { 'source-id': sourceId } : {}),
    };

    const { data, error } = await mng.createRole({
      client,
      body,
    });

    if (error) throw error;

    const result = data as Role;
    if (notify) {
      handleSuccess('createRole', `Role '${name}' created successfully`, notify);
    }
    return result;
  } catch (error: any) {
    handleError(error, 'createRole', notify);
    throw error;
  }
}

async function updateRole(
  roleId: string,
  name: string,
  description?: string,
  notify?: boolean,
): Promise<Role> {
  try {
    init();

    const client = mngClient.client;

    const body: UpdateRoleRequest = {
      name,
      description: description || '',
    };

    const { data, error } = await mng.updateRole({
      client,
      body,
      path: { role_id: roleId },
    });
    if (error) throw error;

    if (notify) {
      handleSuccess('updateRole', `Role '${name}' updated successfully`, notify);
    }

    return data as Role;
  } catch (error: any) {
    handleError(error, 'updateRole', notify);
    throw error;
  }
}

async function deleteRole(roleId: string, notify?: boolean): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error: deleteRoleError } = await mng.deleteRole({
      client,
      path: { role_id: roleId },
    });
    if (deleteRoleError) throw deleteRoleError;

    if (notify) {
      handleSuccess('deleteRole', `Role '${roleId}' deleted successfully`, notify);
    }
    return true;
  } catch (error: any) {
    console.error('Failed to delete role', error);
    handleError(error, 'deleteRole', notify);
    throw error;
  }
}

/**
 * Delete a role, optionally revoking the grants it holds along with it.
 *
 * Separate from `deleteRole` rather than an extra argument on it: that wrapper
 * is called from the roles list and must keep its exact behaviour.
 *
 * Without `force` the server answers `409 RoleHasGrants` for any role holding
 * grants, on every built-in authorizer except OpenFGA, which removes a role's
 * grants with it regardless.
 */
async function deleteRoleWithForce(
  roleId: string,
  force: boolean,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error: deleteRoleError } = await mng.deleteRole({
      client,
      path: { role_id: roleId },
      ...(force ? { query: { force: true } } : {}),
    });
    if (deleteRoleError) throw deleteRoleError;

    if (notify) {
      handleSuccess('deleteRole', `Role '${roleId}' deleted successfully`, notify);
    }
    return true;
  } catch (error: any) {
    console.error('Failed to delete role', error);
    handleError(error, 'deleteRole', notify);
    throw error;
  }
}

async function getRoleMetadata(roleId: string, notify?: boolean): Promise<RoleMetadata> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getRoleMetadata({
      client,
      path: { role_id: roleId },
    });

    if (error) throw error;

    const metadata = data as RoleMetadata;

    if (notify) {
      handleSuccess('getRoleMetadata', 'Role metadata retrieved successfully', notify);
    }

    return metadata;
  } catch (error: any) {
    handleError(error, 'getRoleMetadata', notify);
    throw error;
  }
}

async function updateRoleSourceSystem(
  roleId: string,
  providerId: string,
  sourceId: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.updateRoleSourceSystem({
      client,
      path: { role_id: roleId },
      body: { 'provider-id': providerId, 'source-id': sourceId },
    });

    if (error) throw error;

    if (notify) {
      handleSuccess('updateRoleSourceSystem', 'Role source system updated successfully', notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'updateRoleSourceSystem', notify);
    throw error;
  }
}

// Tasks

async function getTaskQueueConfigSoftDeletion(
  warehouseId: string,
): Promise<SoftDeletionQueueConfig> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getTaskQueueConfigSoftDeletion({
      client,
      path: { warehouse_id: warehouseId },
    });

    if (error) throw error;

    return data as SoftDeletionQueueConfig;
  } catch (error: any) {
    handleError(error, 'getTaskQueueConfigSoftDeletion');
    throw error;
  }
}

async function setTaskQueueConfigSoftDeletion(
  warehouseId: string,
  config: SoftDeletionQueueConfig,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.setTaskQueueConfigSoftDeletion({
      client,
      path: { warehouse_id: warehouseId },
      body: { 'queue-config': config },
    });

    if (error) throw error;

    return true;
  } catch (error: any) {
    handleError(error, 'setTaskQueueConfigSoftDeletion');
    throw error;
  }
}

async function getTaskQueueConfigTabularPurge(warehouseId: string): Promise<PurgeQueueConfig> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getTaskQueueConfigTabularPurge({
      client,
      path: { warehouse_id: warehouseId },
    });

    if (error) throw error;

    return data as PurgeQueueConfig;
  } catch (error: any) {
    handleError(error, 'getTaskQueueConfigTabularPurge');
    throw error;
  }
}

async function setTaskQueueConfigTabularPurge(
  warehouseId: string,
  config: PurgeQueueConfig,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.setTaskQueueConfigTabularPurge({
      client,
      path: { warehouse_id: warehouseId },
      body: { 'queue-config': config },
    });

    if (error) throw error;

    return true;
  } catch (error: any) {
    handleError(error, 'setTaskQueueConfigTabularPurge');
    throw error;
  }
}

async function getTaskDetails(
  warehouseId: string,
  taskId: string,
): Promise<GetTaskDetailsResponse> {
  try {
    init();

    const client = mngClient.client;
    const { data, error } = await mng.getTaskDetails({
      client,
      path: { warehouse_id: warehouseId, task_id: taskId },
    });
    if (error) throw error;
    return data as GetTaskDetailsResponse;
  } catch (error: any) {
    // Handle CORS preflight failures and 404 errors gracefully without redirecting to server-offline

    handleError(error, 'getTaskDetails');
    throw error;
  }
}

async function controlTasks(
  warehouseId: string,
  action: ControlTaskAction,
  taskIds: string[],
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;
    const body: ControlTasksRequest = {
      action,
      'task-ids': taskIds,
    };
    const { error } = await mng.controlTasks({
      client,
      path: { warehouse_id: warehouseId },
      body,
    });
    if (error) throw error;

    if (notify) {
      const actionText = action['action-type'];
      const taskText = taskIds.length === 1 ? `Task ${taskIds[0]}` : `${taskIds.length} tasks`;
      let message = '';

      switch (actionText) {
        case 'stop':
          message = `${taskText} stop requested`;
          break;
        case 'cancel':
          message = `${taskText} cancelled`;
          break;
        case 'run-now':
          message = `${taskText} scheduled to run now`;
          break;
        default:
          message = `${taskText} ${actionText} completed`;
      }

      handleSuccess('controlTasks', message, notify);
    }

    return true;
  } catch (error: any) {
    // Handle CORS preflight failures and 404 errors gracefully without redirecting to server-offline

    handleError(error, 'controlTasks');
    throw error;
  }
}

async function listTasks(
  warehouseId: string,
  request: ListTasksRequest,
  notify?: boolean,
): Promise<ListTasksResponse> {
  try {
    init();

    const client = mngClient.client;
    const { data, error } = await mng.listTasks({
      client,
      path: { warehouse_id: warehouseId },
      body: request,
    });
    if (error) throw error;
    return data as ListTasksResponse;
  } catch (error: any) {
    // Handle CORS preflight failures and 404 errors gracefully without redirecting to server-offline

    // For other errors, use the standard error handling. Callers doing best-effort
    // background polling (e.g. the maintenance dashboard) pass notify=false so a
    // repeated 403 for users without task permission doesn't spam snackbars.
    handleError(error, 'listTasks', notify);
    throw error;
  }
}

// Project Task Functions
async function listProjectTasks(
  request: ListProjectTasksRequest,
  notify?: boolean,
): Promise<ListProjectTasksResponse> {
  try {
    init();

    const client = mngClient.client;
    const { data, error } = await mng.listProjectTasks({
      client,
      body: request,
    });
    if (error) throw error;
    return data as ListProjectTasksResponse;
  } catch (error: any) {
    handleError(error, 'listProjectTasks', notify);
    throw error;
  }
}

async function getProjectTaskDetails(taskId: string): Promise<GetProjectTaskDetailsResponse> {
  try {
    init();

    const client = mngClient.client;
    const { data, error } = await mng.getProjectTaskDetails({
      client,
      path: { task_id: taskId },
    });
    if (error) throw error;
    return data as GetProjectTaskDetailsResponse;
  } catch (error: any) {
    handleError(error, 'getProjectTaskDetails');
    throw error;
  }
}

async function controlProjectTasks(
  action: ControlTaskAction,
  taskIds: string[],
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;
    const body: ControlTasksRequest = {
      action,
      'task-ids': taskIds,
    };
    const { error } = await mng.controlProjectTasks({
      client,
      body,
    });
    if (error) throw error;

    if (notify) {
      const actionText = action['action-type'];
      const taskText = taskIds.length === 1 ? `Task ${taskIds[0]}` : `${taskIds.length} tasks`;
      let message = '';

      switch (actionText) {
        case 'stop':
          message = `${taskText} stop requested`;
          break;
        case 'cancel':
          message = `${taskText} cancelled`;
          break;
        case 'run-now':
          message = `${taskText} scheduled to run now`;
          break;
        default:
          message = `${taskText} ${actionText} completed`;
      }

      handleSuccess('controlProjectTasks', message, notify);
    }

    return true;
  } catch (error: any) {
    handleError(error, 'controlProjectTasks');
    throw error;
  }
}

async function getProjectTaskLogCleanupConfig(
  projectId?: string,
  notify?: boolean,
): Promise<GetTaskLogCleanupConfig> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.getProjectTaskQueueConfigTaskLogCleanup({
      client,
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'getProjectTaskLogCleanupConfig',
        'Task log cleanup config retrieved successfully',
        notify,
      );
    }
    return data as GetTaskLogCleanupConfig;
  } catch (error: any) {
    handleError(error, 'getProjectTaskLogCleanupConfig');
    throw error;
  }
}

async function setProjectTaskLogCleanupConfig(
  config: SetTaskLogCleanupConfig,
  projectId?: string,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { error } = await mng.setProjectTaskQueueConfigTaskLogCleanup({
      client,
      body: config,
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });

    if (error) throw error;

    if (notify) {
      handleSuccess(
        'setProjectTaskLogCleanupConfig',
        'Task log cleanup config updated successfully',
        notify,
      );
    }
    return true;
  } catch (error: any) {
    handleError(error, 'setProjectTaskLogCleanupConfig');
    throw error;
  }
}

// Authorizer Actions - OpenFGA relations for permission delegation
// These work with ALL authorization backends (allow-all, openfga, future backends)

async function getAuthorizerServerActions(notify?: boolean): Promise<OpenFgaServerAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerServerActions({
      client,
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaServerAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerServerActions',
        'Server authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerServerActions', notify);
    throw error;
  }
}

// Catalog Actions - Operational permissions (what you can DO)
// These work with ALL authorization backends (allow-all, openfga, future backends)

async function getServerCatalogActions(notify?: boolean): Promise<LakekeeperServerAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogServerActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getServerActions({
      client,
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperServerAction[];

    if (notify) {
      handleSuccess(
        'getServerCatalogActions',
        'Server catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getServerCatalogActions', notify);
    throw error;
  }
}

async function getAuthorizerProjectActions(notify?: boolean): Promise<OpenFgaProjectAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerProjectActions({ client });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaProjectAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerProjectActions',
        'Project authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerProjectActions', notify);
    throw error;
  }
}

/**
 * The authorizer actions held on one named project, rather than on whichever
 * project the session has selected.
 *
 * A separate wrapper for the same reason `getProjectCatalogActionsFor` is one:
 * `getAuthorizerProjectActions` answers for the selection and is called from
 * surfaces that want exactly that, so it keeps its signature and its behaviour.
 * A page that is open on a project it has not switched to — the project detail
 * page — has to name the project it is asking about, or it gates its tabs on
 * somebody else's permissions.
 */
async function getAuthorizerProjectActionsFor(
  projectId: string,
  notify?: boolean,
): Promise<OpenFgaProjectAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerProjectActions({
      client,
      headers: { 'x-project-id': projectId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaProjectAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerProjectActionsFor',
        'Project authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerProjectActionsFor', notify);
    throw error;
  }
}

async function getProjectCatalogActions(notify?: boolean): Promise<LakekeeperProjectAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogProjectActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getProjectActions({ client });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperProjectAction[];

    if (notify) {
      handleSuccess(
        'getProjectCatalogActions',
        'Project catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getProjectCatalogActions', notify);
    throw error;
  }
}

/**
 * Catalog actions for a NAMED project, rather than the one that is currently
 * selected.
 *
 * `getProjectCatalogActions` sends no `x-project-id`, so the server answers for
 * the session's default project — right for every pane that acts on the
 * selection, and wrong for a page that lists projects and has to gate rename
 * and delete on each row separately. This asks the same endpoint the same way,
 * naming the project.
 */
async function getProjectCatalogActionsFor(
  projectId: string,
  notify?: boolean,
): Promise<LakekeeperProjectAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogProjectActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getProjectActions({
      client,
      headers: { 'x-project-id': projectId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperProjectAction[];

    if (notify) {
      handleSuccess(
        'getProjectCatalogActionsFor',
        'Project catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getProjectCatalogActionsFor', notify);
    throw error;
  }
}

async function getAuthorizerWarehouseActions(
  warehouseId: string,
  notify?: boolean,
): Promise<OpenFgaWarehouseAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerWarehouseActions({
      client,
      path: { warehouse_id: warehouseId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaWarehouseAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerWarehouseActions',
        'Warehouse authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerWarehouseActions', notify);
    return [];
  }
}

async function getWarehouseCatalogActions(
  warehouseId: string,
  notify?: boolean,
): Promise<LakekeeperWarehouseAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogWarehouseActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getWarehouseActions({
      client,
      path: { warehouse_id: warehouseId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperWarehouseAction[];

    if (notify) {
      handleSuccess(
        'getWarehouseCatalogActions',
        'Warehouse catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getWarehouseCatalogActions', notify);
    return [];
  }
}
async function getAuthorizerNamespaceActions(
  namespaceId: string,
  notify?: boolean,
): Promise<OpenFgaNamespaceAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerNamespaceActions({
      client,
      path: { namespace_id: namespaceId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaNamespaceAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerNamespaceActions',
        'Namespace authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerNamespaceActions', notify);
    return [];
  }
}

async function getNamespaceCatalogActions(
  warehouseId: string,
  namespaceId: string,
  notify?: boolean,
): Promise<LakekeeperNamespaceAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogNamespaceActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getNamespaceActions({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperNamespaceAction[];

    if (notify) {
      handleSuccess(
        'getNamespaceCatalogActions',
        'Namespace catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getNamespaceCatalogActions', notify);
    return [];
  }
}

async function getAuthorizerTableActions(
  tableId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<OpenFgaTableAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerTableActions({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaTableAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerTableActions',
        'Table authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerTableActions', notify);
    return [];
  }
}

async function getTableCatalogActions(
  tableId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<LakekeeperTableAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogTableActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getTableActions({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperTableAction[];

    if (notify) {
      handleSuccess('getTableCatalogActions', 'Table catalog actions retrieved successfully', true);
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getTableCatalogActions', notify);
    return [];
  }
}

async function getAuthorizerGenericTableActions(
  genericTableId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<OpenFgaGenericTableAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerGenericTableActions({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaGenericTableAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerGenericTableActions',
        'Generic table authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerGenericTableActions', notify);
    return [];
  }
}

async function getGenericTableCatalogActions(
  genericTableId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<LakekeeperGenericTableAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogGenericTableActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getGenericTableActions({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperGenericTableAction[];

    if (notify) {
      handleSuccess(
        'getGenericTableCatalogActions',
        'Generic table catalog actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getGenericTableCatalogActions', notify);
    return [];
  }
}

async function getAuthorizerViewActions(
  viewId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<OpenFgaViewAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerViewActions({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaViewAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerViewActions',
        'View authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerViewActions', notify);
    return [];
  }
}

async function getViewCatalogActions(
  viewId: string,
  warehouseId: string,
  notify?: boolean,
): Promise<LakekeeperViewAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogViewActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getViewActions({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperViewAction[];

    if (notify) {
      handleSuccess('getViewCatalogActions', 'View catalog actions retrieved successfully', true);
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getViewCatalogActions', notify);
    return [];
  }
}

async function getAuthorizerRoleActions(
  roleId: string,
  notify?: boolean,
): Promise<OpenFgaRoleAction[]> {
  try {
    if (!appConfig.enabledAuthentication) return [];

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getAuthorizerRoleActions({
      client,
      path: { role_id: roleId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as OpenFgaRoleAction[];

    if (notify) {
      handleSuccess(
        'getAuthorizerRoleActions',
        'Role authorizer actions retrieved successfully',
        true,
      );
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getAuthorizerRoleActions', notify);
    return [];
  }
}

/**
 * What this caller may do to one tag definition.
 *
 * Per-tag, unlike the project-scoped `create_tag`/`list_tags`: rights on the
 * project say who may add definitions, not who may rename or delete an existing
 * one. Reading grants on a tag is in here too, which is why a caller can hold
 * `read` and still be refused the Grants pane.
 */
async function getTagCatalogActions(
  tagDefinitionId: string,
  notify?: boolean,
): Promise<LakekeeperTagAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogTagActions;
    }

    init();
    const client = mngClient.client;
    const { data, error } = await mng.getTagActions({
      client,
      path: { tag_definition_id: tagDefinitionId },
    });
    if (error) throw error;
    return ((data ?? {})['allowed-actions'] ?? []) as LakekeeperTagAction[];
  } catch (error: any) {
    // A refusal here is an answer, not a failure: the surfaces gate on it.
    handleError(error, 'getTagCatalogActions', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function getRoleCatalogActions(
  roleId: string,
  projectId?: string,
  notify?: boolean,
): Promise<LakekeeperRoleActionKind[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogRoleActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getRoleActions({
      client,
      path: { role_id: roleId },
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperRoleActionKind[];

    if (notify) {
      handleSuccess('getRoleCatalogActions', 'Role catalog actions retrieved successfully', true);
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getRoleCatalogActions', notify);
    return [];
  }
}

async function getUserCatalogActions(
  userId: string,
  notify?: boolean,
): Promise<LakekeeperUserAction[]> {
  try {
    if (!appConfig.enabledAuthentication) {
      return permissionActions.catalogUserActions;
    }

    init();

    const client = mngClient.client;

    const { data, error } = await mng.getUserActions({
      client,
      path: { user_id: userId },
    });

    if (error) throw error;

    const actions = (data ?? {})['allowed-actions'] as LakekeeperUserAction[];

    if (notify) {
      handleSuccess('getUserCatalogActions', 'User catalog actions retrieved successfully', true);
    }

    return actions;
  } catch (error: any) {
    handleError(error, 'getUserCatalogActions', notify);
    return [];
  }
}

// Batch Permission Checks
async function batchCheckActions(
  checks: Array<{
    id?: string | null;
    identity?: any | null;
    operation: any;
  }>,
  errorOnNotFound?: boolean,
  notify?: boolean,
): Promise<Array<{ allowed: boolean; id?: string | null }>> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.batchCheckActions({
      client,
      body: {
        checks,
        'error-on-not-found': errorOnNotFound ?? false,
      },
    });

    if (error) throw error;

    const results = (data?.results ?? []) as Array<{
      allowed: boolean;
      id?: string | null;
    }>;

    if (notify) {
      handleSuccess(
        'batchCheckActions',
        `Batch check completed: ${results.filter((r) => r.allowed).length}/${results.length} allowed`,
        notify,
      );
    }

    return results;
  } catch (error: any) {
    handleError(error, 'batchCheckActions', notify);
    throw error;
  }
}

async function checkAction(
  operation: any,
  identity?: any | null,
  notify?: boolean,
): Promise<boolean> {
  try {
    init();

    const client = mngClient.client;

    const { data, error } = await mng.check({
      client,
      body: {
        operation,
        identity: identity ?? null,
      },
    });

    if (error) throw error;

    const allowed = (data?.allowed ?? false) as boolean;

    if (notify) {
      handleSuccess('checkAction', `Action ${allowed ? 'allowed' : 'denied'}`, notify);
    }

    return allowed;
  } catch (error: any) {
    handleError(error, 'checkAction', notify);
    throw error;
  }
}

function handleSuccess(functionName: string, msg: string, notify?: boolean) {
  const visual = useVisualStore();
  const notificationStore = useNotificationStore();

  // Always show snackbar
  visual.setSnackbarMsg({
    function: functionName,
    text: msg,
    ttl: 3000,
    ts: Date.now(),
    type: Type.SUCCESS,
  });

  // Only add to notification store for persistent notifications if notify is true
  if (notify) {
    notificationStore.addNotification({
      function: functionName,
      stack: [],
      text: msg,
      type: Type.SUCCESS,
    });
  }
}
// internal
function copyToClipboard(text: string) {
  const visual = useVisualStore();
  const t = `${text}`;

  setTimeout(() => {
    navigator.clipboard.writeText(t).then(
      () => {
        const msg = `Copied to clipboard: ${t.substring(0, 20)}...`;

        visual.setSnackbarMsg({
          function: 'copyToClipboard',
          text: msg,
          ttl: 3000,
          ts: Date.now(),
          type: Type.SUCCESS,
        });
      },
      (err) => {
        console.error('failed', err);
        const msg = `Failed to copy: ${err} ${t}`;
        visual.setSnackbarMsg({
          function: 'copyToClipboard',
          text: msg,
          ttl: 3000,
          ts: Date.now(),
          type: Type.ERROR,
        });
      },
    );
  });
}

async function getNewToken(auth: any, tokenDialog?: any) {
  const visual = useVisualStore();
  // const userStore = useUserStore();

  try {
    if (!auth) {
      throw new Error('Authentication not configured');
    }

    // Get current user token instead of forcing a refresh
    const user = await auth.refreshToken(); //userStore.getUser();

    if (user?.access_token) {
      const expiresAt = user.token_expires_at
        ? new Date(user.token_expires_at * 1000).toLocaleString()
        : 'unknown';

      // Try to copy to clipboard with Safari-compatible fallback
      const copySuccess = await tryClipboardCopy(user.access_token);

      if (copySuccess) {
        visual.setSnackbarMsg({
          function: 'getNewToken',
          text: `Token copied to clipboard. Expires at: ${expiresAt}`,
          ttl: 3000,
          ts: Date.now(),
          type: Type.SUCCESS,
        });
      } else {
        // If copy fails and we have a dialog, show it
        if (tokenDialog && tokenDialog.show) {
          tokenDialog.show(user.access_token, expiresAt);
        } else {
          // Fallback to alert if no dialog available
          const message = `Your access token (expires: ${expiresAt}):\n\n${user.access_token}`;
          setTimeout(() => {
            alert(message);
          }, 100);
        }

        visual.setSnackbarMsg({
          function: 'getNewToken',
          text: `Token displayed in dialog. Please copy it manually.`,
          ttl: 3000,
          ts: Date.now(),
          type: Type.INFO,
        });
      }
    } else {
      throw new Error('No access token available');
    }
  } catch (error) {
    handleError(error, new Error('Failed to get new token'));
  }
}

// Helper function to copy text to clipboard with multiple fallback methods for Safari compatibility
async function tryClipboardCopy(text: string): Promise<boolean> {
  // Method 1: Try modern clipboard API
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn('Clipboard API failed:', err);
    }
  }

  // Method 2: Try execCommand with visible textarea
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'absolute';
    textArea.style.left = '-9999px';
    textArea.style.top = '0';
    textArea.style.opacity = '0';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);

    // For iOS Safari
    if (navigator.userAgent.match(/ipad|iphone/i)) {
      const range = document.createRange();
      range.selectNodeContents(textArea);
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      textArea.setSelectionRange(0, text.length);
    } else {
      textArea.select();
    }

    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);

    if (successful) {
      return true;
    }
  } catch (err) {
    console.warn('execCommand copy failed:', err);
  }

  // All methods failed
  return false;
}

/**
 * Tables in a namespace with their uuids alongside their names.
 *
 * A separate wrapper rather than a flag on `listTables`: only the grant views
 * need the uuids, and they need them to work backwards — a grant names a table
 * by id while every route names it by path. Paired arrays, as the API returns
 * them.
 */
async function listTableUuids(
  warehouseId: string,
  namespace: string,
  notify?: boolean,
): Promise<{ names: string[]; uuids: string[] }> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.listTables({
      client,
      path: { prefix: warehouseId, namespace },
      query: { returnUuids: true, pageSize: 1000 },
    });
    if (error) throw error;
    const result = data as ListTablesResponse;
    return {
      names: (result.identifiers ?? []).map((i: any) => i.name),
      uuids: (result['table-uuids'] ?? []) as string[],
    };
  } catch (error: any) {
    handleError(error, 'listTableUuids', notify);
    throw error;
  }
}

/** Views in a namespace with their uuids. See `listTableUuids`. */
async function listViewUuids(
  warehouseId: string,
  namespace: string,
  notify?: boolean,
): Promise<{ names: string[]; uuids: string[] }> {
  try {
    const client = iceClient.client;
    const { data, error } = await ice.listViews({
      client,
      path: { prefix: warehouseId, namespace },
      query: { returnUuids: true, pageSize: 1000 },
    });
    if (error) throw error;
    const result = data as any;
    return {
      names: (result.identifiers ?? []).map((i: any) => i.name),
      // `listViews` answers with `ListTablesResponse`, whose uuid field is
      // `table-uuids` — there is no `view-uuids` in the contract, so reading it
      // yielded an empty list and every view lost its grant identity. The
      // fallback covers a server that spells it the other way.
      uuids: (result['table-uuids'] ?? result['view-uuids'] ?? []) as string[],
    };
  } catch (error: any) {
    handleError(error, 'listViewUuids', notify);
    throw error;
  }
}

/**
 * One page of a namespace's namespaces, tables or views, each with its
 * protection flag. A separate wrapper so the shared list functions keep their
 * shape; the flag comes with the list, so no per-item request is needed.
 * `protected` is null where the server did not answer the flag.
 */
async function listWithProtection(
  warehouseId: string,
  list: 'namespaces' | 'tables' | 'views',
  namespacePath: string,
  pageToken?: string,
  pageSize: number = 100,
  notify?: boolean,
): Promise<{ items: Array<{ path: string[]; protected: boolean | null }>; next: string }> {
  try {
    const client = iceClient.client;
    const query = {
      pageToken: pageToken || undefined,
      pageSize,
      returnProtectionStatus: true,
    };
    let names: string[][] = [];
    let flags: boolean[] | undefined;
    let next: string | null | undefined;
    if (list === 'namespaces') {
      const { data, error } = await ice.listNamespaces({
        client,
        path: { prefix: warehouseId },
        query: { ...query, parent: namespacePath || undefined },
      });
      if (error) throw error;
      names = (data.namespaces ?? []) as string[][];
      flags = data['protection-status'];
      next = data['next-page-token'];
    } else {
      const call = list === 'tables' ? ice.listTables : ice.listViews;
      const { data, error } = await call({
        client,
        path: { prefix: warehouseId, namespace: namespacePath },
        query,
      });
      if (error) throw error;
      const result = data as ListTablesResponse;
      names = (result.identifiers ?? []).map((i: any) => [...(i.namespace ?? []), i.name]);
      flags = result['protection-status'];
      next = result['next-page-token'];
    }
    return {
      items: names.map((path, i) => ({ path, protected: flags?.[i] ?? null })),
      next: next || '',
    };
  } catch (error: any) {
    handleError(error, 'listWithProtection', notify);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Grants [Preview]
//
// Every resource level publishes the same triad — list, apply, and the
// grantable vocabulary — so these wrappers are deliberately uniform: the
// dispatch from a `GrantResourceRef` to the right triad lives in the
// `useGrants` composable, not here. This file stays a flat mirror of the API.
//
// Two things are true of all of them. Listings page, and the token must be
// followed until it is *absent* — a short or empty page does not mean the end.
// And `apply` answers 204 with no body, so callers re-read rather than patching
// their local copy from the response.
// ---------------------------------------------------------------------------

/**
 * Everything one principal holds across the project.
 *
 * Requires exactly one of `principalUser` / `principalRole`. Not every
 * authorizer can answer this — one that stores permissions per resource reports
 * 501 `GrantListingNotImplemented` rather than reading its whole store — so
 * callers must be ready to fall back to the per-resource listings.
 */
// Grant reads are speculative by design: the hierarchy asks every level from the
// server down, and a caller who may read grants on a namespace but not on the
// server is the normal case, not an error. Each surface already renders the
// refusal in place (a lock on the level, or an empty pane), so a 403 here must
// not also raise a snackbar — that is the "ServerActionForbidden" popup on the
// hierarchy page. Every other status still notifies.
async function listGrantsForPrincipal(
  options: GrantListOptions,
  projectId?: string,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listGrants({
      client,
      query: { ...options },
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listGrantsForPrincipal', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

/**
 * The privileges this server's authorizer accepts, per resource type.
 *
 * Static for a given deployment and identical for every caller, which is what
 * makes it cacheable — the per-caller `allowed` decision comes from the
 * per-resource endpoints instead.
 */
async function getGrantablePrivilegesVocabulary(
  notify?: boolean,
): Promise<GrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getGrantablePrivileges({ client });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(
      error,
      'getGrantablePrivilegesVocabulary',
      isForbiddenError(error) ? false : notify,
    );
    throw error;
  }
}

// ---- server ---------------------------------------------------------------

async function listServerGrants(
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listServerGrants({ client, query: { ...options } });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listServerGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyServerGrants(body: ApplyGrantsRequest, notify?: boolean): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyServerGrants({ client, body });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyServerGrants', notify);
    throw error;
  }
}

async function getServerGrantablePrivileges(
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getServerGrantablePrivileges({
      client,
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getServerGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- project --------------------------------------------------------------

async function listProjectGrants(
  options?: GrantListOptions,
  projectId?: string,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    // The project endpoints carry no path segment: `x-project-id` is what
    // addresses them, so passing it is the only way to read a project other
    // than the selected one.
    const { data, error } = await mng.listProjectGrants({
      client,
      query: { ...options },
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listProjectGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyProjectGrants(
  body: ApplyGrantsRequest,
  projectId?: string,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyProjectGrants({
      client,
      body,
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyProjectGrants', notify);
    throw error;
  }
}

async function getProjectGrantablePrivileges(
  principal?: GrantPrincipalFilter,
  projectId?: string,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getProjectGrantablePrivileges({
      client,
      query: { ...principal },
      headers: projectId ? { 'x-project-id': projectId } : undefined,
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getProjectGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- warehouse ------------------------------------------------------------

async function listWarehouseGrants(
  warehouseId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listWarehouseGrants({
      client,
      path: { warehouse_id: warehouseId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listWarehouseGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyWarehouseGrants(
  warehouseId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyWarehouseGrants({
      client,
      path: { warehouse_id: warehouseId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyWarehouseGrants', notify);
    throw error;
  }
}

async function getWarehouseGrantablePrivileges(
  warehouseId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getWarehouseGrantablePrivileges({
      client,
      path: { warehouse_id: warehouseId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getWarehouseGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- namespace ------------------------------------------------------------

async function listNamespaceGrants(
  warehouseId: string,
  namespaceId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listNamespaceGrants({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listNamespaceGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyNamespaceGrants(
  warehouseId: string,
  namespaceId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyNamespaceGrants({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyNamespaceGrants', notify);
    throw error;
  }
}

async function getNamespaceGrantablePrivileges(
  warehouseId: string,
  namespaceId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getNamespaceGrantablePrivileges({
      client,
      path: { warehouse_id: warehouseId, namespace_id: namespaceId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getNamespaceGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- table ----------------------------------------------------------------

async function listTableGrants(
  warehouseId: string,
  tableId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTableGrants({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTableGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyTableGrants(
  warehouseId: string,
  tableId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyTableGrants({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyTableGrants', notify);
    throw error;
  }
}

async function getTableGrantablePrivileges(
  warehouseId: string,
  tableId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getTableGrantablePrivileges({
      client,
      path: { warehouse_id: warehouseId, table_id: tableId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getTableGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- view -----------------------------------------------------------------

async function listViewGrants(
  warehouseId: string,
  viewId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listViewGrants({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listViewGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyViewGrants(
  warehouseId: string,
  viewId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyViewGrants({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyViewGrants', notify);
    throw error;
  }
}

async function getViewGrantablePrivileges(
  warehouseId: string,
  viewId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getViewGrantablePrivileges({
      client,
      path: { warehouse_id: warehouseId, view_id: viewId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getViewGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

// ---- generic table --------------------------------------------------------

async function listGenericTableGrants(
  warehouseId: string,
  genericTableId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listGenericTableGrants({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listGenericTableGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyGenericTableGrants(
  warehouseId: string,
  genericTableId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyGenericTableGrants({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyGenericTableGrants', notify);
    throw error;
  }
}

async function getGenericTableGrantablePrivileges(
  warehouseId: string,
  genericTableId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getGenericTableGrantablePrivileges({
      client,
      path: { warehouse_id: warehouseId, generic_table_id: genericTableId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(
      error,
      'getGenericTableGrantablePrivileges',
      isForbiddenError(error) ? false : notify,
    );
    throw error;
  }
}

// ---- tag definition -------------------------------------------------------

async function listTagGrants(
  tagDefinitionId: string,
  options?: GrantListOptions,
  notify?: boolean,
): Promise<ListGrantsResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.listTagGrants({
      client,
      path: { tag_definition_id: tagDefinitionId },
      query: { ...options },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'listTagGrants', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

async function applyTagGrants(
  tagDefinitionId: string,
  body: ApplyGrantsRequest,
  notify?: boolean,
): Promise<void> {
  try {
    init();
    const client = mngClient.client;
    const { error } = await mng.applyTagGrants({
      client,
      path: { tag_definition_id: tagDefinitionId },
      body,
    });
    if (error) throw error;
  } catch (error) {
    handleError(error, 'applyTagGrants', notify);
    throw error;
  }
}

async function getTagGrantablePrivileges(
  tagDefinitionId: string,
  principal?: GrantPrincipalFilter,
  notify?: boolean,
): Promise<ResourceGrantablePrivilegesResponse> {
  try {
    init();
    const client = mngClient.client;
    const { data, error } = await mng.getTagGrantablePrivileges({
      client,
      path: { tag_definition_id: tagDefinitionId },
      query: { ...principal },
    });
    if (error) throw error;
    return data;
  } catch (error) {
    handleError(error, 'getTagGrantablePrivileges', isForbiddenError(error) ? false : notify);
    throw error;
  }
}

export function useFunctions(config?: any) {
  // Set the injected config if provided
  if (config) {
    appConfig = config;
  } else if (!appConfig) {
    // Try to inject config if not already set
    appConfig = inject<any>('appConfig', {
      enabledAuthentication: false,
      enabledPermissions: false,
      icebergCatalogUrl: 'http://localhost:8181',
    });
  }

  init();

  // Define all functions
  const functions = {
    getServerInfo,
    loadProjectList,
    listWarehouses,
    listWarehousesByProject,
    getWarehouse,
    listNamespaces,
    createNamespace,
    listTables,
    listWithProtection,
    dropNamespace,
    setError,
    createUser,
    bootstrapServer,
    createWarehouse,
    deleteWarehouse,
    getWarehouseAssignmentsById,
    updateWarehouseAssignmentsById,
    searchRole,
    searchTabular,
    searchTabularQuiet,
    listRoles,
    listRoleMembers,
    addRoleMembers,
    removeRoleMember,
    listRoleMemberOf,
    listRoleTransitiveMembers,
    listRoleTransitiveMemberOf,
    listUserTransitiveRoles,
    listUserRoles,
    setWarehouseManagedBy,
    deleteRole,
    deleteRoleWithForce,
    getRole,
    createRole,
    updateRole,
    getRoleAssignmentsById,
    updateRoleAssignmentsById,
    getUser,
    searchUser,
    copyToClipboard,
    whoAmI,
    getServerAssignments,
    updateServerAssignments,
    icebergCatalogUrl,
    icebergCatalogUrlSuffixed,
    // New authorizer actions (OpenFGA relations - work with ALL backends)
    getAuthorizerServerActions,
    getAuthorizerProjectActions,
    getAuthorizerProjectActionsFor,
    getAuthorizerWarehouseActions,
    getAuthorizerNamespaceActions,
    getAuthorizerTableActions,
    getAuthorizerViewActions,
    getAuthorizerGenericTableActions,
    getAuthorizerRoleActions,
    // New catalog actions (operational permissions - work with ALL backends)
    getServerCatalogActions,
    getProjectCatalogActions,
    getWarehouseCatalogActions,
    getNamespaceCatalogActions,
    getTableCatalogActions,
    getViewCatalogActions,
    getGenericTableCatalogActions,
    getTagCatalogActions,
    getRoleCatalogActions,
    getUserCatalogActions,
    getNamespaceAssignmentsById,
    updateNamespaceAssignmentsById,
    loadNamespaceMetadata,
    updateNamespaceProperties,
    updateTableProperties,
    updateViewProperties,
    rollbackBranch,
    createBranch,
    renameBranch,
    deleteBranch,
    createTag,
    renameTag,
    deleteTag,
    listViews,
    listGenericTables,
    listDeletedTabulars,
    loadTable,
    loadTableCustomized,
    loadTableVendedCredentials,
    loadView,
    loadGenericTable,
    loadGenericTableCredentials,
    createGenericTable,
    dropGenericTable,
    dropGenericTableWithOptions,
    renameGenericTable,
    updateTableAssignmentsById,
    updateViewAssignmentsById,
    updateGenericTableAssignmentsById,
    getTableAssignmentsById,
    getViewAssignmentsById,
    getGenericTableAssignmentsById,
    getProjectAssignments,
    updateProjectAssignments,
    renameWarehouse,
    updateStorageCredential,
    updateStorageProfile,
    updateStorageSettings,
    validateWarehouse,
    validateStorageProfile,
    validateStorageCredential,
    validateStorageAccess,
    updateWarehouseDeleteProfile,
    dropView,
    dropTable,
    renameTable,
    renameView,
    moveTable,
    moveView,
    registerTable,
    createIcebergTable,
    listUser,
    deleteUser,
    createProject,
    renameProject,
    deleteProject,
    getProjectCatalogActionsFor,
    setWarehouseManagedAccess,
    setNamespaceManagedAccess,
    getNamespaceById,
    getWarehouseById,
    getProject,
    updateUserById,
    undropTabular,
    getWarehouseStatistics,
    getEndpointStatistics,
    setWarehouseProtection,
    // Governance tags
    listTagDefinitions,
    listAllTagDefinitions,
    createTagDefinition,
    getTagDefinition,
    updateTagDefinition,
    deleteTagDefinition,
    listTagAttachments,
    listAllTagAttachments,
    getTagAssignmentsById,
    updateTagAssignmentsById,
    listWarehouseTags,
    setWarehouseTag,
    deleteWarehouseTag,
    listNamespaceTags,
    setNamespaceTag,
    deleteNamespaceTag,
    listTableTags,
    setTableTag,
    deleteTableTag,
    listViewTags,
    setViewTag,
    deleteViewTag,
    listGenericTableTags,
    setGenericTableTag,
    deleteGenericTableTag,
    listTableColumnTags,
    listAllColumnTags,
    setTableColumnTag,
    deleteTableColumnTag,
    setTableColumnTagSilent,
    deleteTableColumnTagSilent,
    setWarehouseFormatVersionPolicy,
    moveNamespace,
    setNamespaceProtection,
    getNamespaceProtection,
    getTableProtection,
    setTableProtection,
    setViewProtection,
    getViewProtection,
    getGenericTableProtection,
    setGenericTableProtection,
    // Warehouse activation/deactivation
    activateWarehouse,
    deactivateWarehouse,
    // Role metadata functions
    getRoleMetadata,
    updateRoleSourceSystem,
    // Permission check functions
    batchCheckActions,
    checkAction,
    // Task functions
    getTaskQueueConfigSoftDeletion,
    setTaskQueueConfigSoftDeletion,
    getTaskQueueConfigTabularPurge,
    setTaskQueueConfigTabularPurge,
    getTaskDetails,
    controlTasks,
    listTasks,
    // Project task functions
    listProjectTasks,
    getProjectTaskDetails,
    controlProjectTasks,
    getProjectTaskLogCleanupConfig,
    setProjectTaskLogCleanupConfig,
    getNewToken,
    handleError,
    listTableUuids,
    listViewUuids,
    // Grants [Preview]
    listGrantsForPrincipal,
    getGrantablePrivilegesVocabulary,
    listServerGrants,
    applyServerGrants,
    getServerGrantablePrivileges,
    listProjectGrants,
    applyProjectGrants,
    getProjectGrantablePrivileges,
    listWarehouseGrants,
    applyWarehouseGrants,
    getWarehouseGrantablePrivileges,
    listNamespaceGrants,
    applyNamespaceGrants,
    getNamespaceGrantablePrivileges,
    listTableGrants,
    applyTableGrants,
    getTableGrantablePrivileges,
    listViewGrants,
    applyViewGrants,
    getViewGrantablePrivileges,
    listGenericTableGrants,
    applyGenericTableGrants,
    getGenericTableGrantablePrivileges,
    listTagGrants,
    applyTagGrants,
    getTagGrantablePrivileges,
  };

  // Return functions with simple boolean notification control
  return functions;
}

export default {
  install: (app: App) => {
    const functions = useFunctions();
    app.provide('functions', functions);
    app.config.globalProperties.$functions = functions;
  },
};

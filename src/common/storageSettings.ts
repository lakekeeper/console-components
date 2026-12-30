import type { StorageLayout, StorageSettings } from '@/gen/management/types.gen';

// The storage settings of a warehouse change without the credential
// (`PATCH …/storage/settings`). Everything else in the profile is the
// connection, which changes only with a full profile update. The field lists
// follow "Changing Storage Settings" in Lakekeeper's docs/docs/storage.md.

export type SettingsStorageType = StorageSettings['type'];
export type SettingKind = 'boolean' | 'seconds' | 'layout';
export type SettingValue = boolean | number | StorageLayout | null;

export interface SettingField {
  key: string;
  label: string;
  hint: string;
  kind: SettingKind;
  // What the server uses when the setting is not set.
  defaultValue: boolean | number | null;
  // The server accepts `null`, which resets the setting to its default.
  nullable: boolean;
  // Upper bound the server enforces, said before the request rather than after.
  max?: number;
}

const LAYOUT: SettingField = {
  key: 'storage-layout',
  label: 'Storage layout',
  hint: 'Applies to new namespaces and tables. Existing data stays where it is.',
  kind: 'layout',
  defaultValue: null,
  nullable: true,
};

const STS_VALIDITY: SettingField = {
  key: 'sts-token-validity-seconds',
  label: 'Token validity (seconds)',
  hint: 'How long vended credentials stay valid.',
  kind: 'seconds',
  defaultValue: 3600,
  nullable: false,
};

const REMOTE_SIGNING: SettingField = {
  key: 'remote-signing-enabled',
  label: 'Remote signing',
  hint: 'Lets clients have their requests signed by Lakekeeper.',
  kind: 'boolean',
  defaultValue: true,
  nullable: false,
};

const PUSH_DELETE: SettingField = {
  key: 'push-s3-delete-disabled',
  label: 'Disable push S3 delete',
  hint: 'Sends s3.delete-enabled=false, so Spark does not delete files itself on DROP TABLE … PURGE.',
  kind: 'boolean',
  defaultValue: true,
  nullable: false,
};

export const STORAGE_SETTING_FIELDS: Record<SettingsStorageType, SettingField[]> = {
  s3: [
    {
      key: 'sts-enabled',
      label: 'Vended credentials (STS)',
      hint: 'Vend temporary credentials to clients.',
      kind: 'boolean',
      defaultValue: false,
      nullable: false,
    },
    STS_VALIDITY,
    REMOTE_SIGNING,
    PUSH_DELETE,
    {
      key: 'allow-object-tagging',
      label: 'Allow object tagging',
      hint: 'Clients that may write a table may also read and set the tags of its objects.',
      kind: 'boolean',
      defaultValue: false,
      nullable: true,
    },
    {
      key: 'allow-alternative-protocols',
      label: 'Allow s3a / s3n protocols',
      hint: 'Only for registering old Hadoop tables. Tables with s3a paths work only in Java engines.',
      kind: 'boolean',
      defaultValue: false,
      nullable: true,
    },
    {
      key: 'sts-session-policy-principal',
      label: 'Principal in STS session policy',
      hint: 'Some S3-compatible STS services need "Principal": "*"; AWS and MinIO refuse it.',
      kind: 'boolean',
      defaultValue: false,
      nullable: true,
    },
    LAYOUT,
  ],
  stackit: [
    {
      key: 'sts-enabled',
      label: 'Vended credentials (STS)',
      hint: 'Vend temporary credentials to clients.',
      kind: 'boolean',
      defaultValue: true,
      nullable: false,
    },
    STS_VALIDITY,
    REMOTE_SIGNING,
    PUSH_DELETE,
    LAYOUT,
  ],
  adls: [
    {
      key: 'sas-enabled',
      label: 'Vended credentials (SAS)',
      hint: 'Vend SAS tokens to clients.',
      kind: 'boolean',
      defaultValue: true,
      nullable: false,
    },
    {
      key: 'sas-token-validity-seconds',
      label: 'Token validity (seconds)',
      hint: 'How long SAS tokens stay valid. At most 7 days (604800).',
      kind: 'seconds',
      defaultValue: 3600,
      nullable: true,
      max: 604800,
    },
    {
      key: 'allow-alternative-protocols',
      label: 'Allow abfs:// in addition to abfss://',
      hint: 'Only for registering old tables.',
      kind: 'boolean',
      defaultValue: false,
      nullable: false,
    },
    LAYOUT,
  ],
  onelake: [
    {
      key: 'sas-enabled',
      label: 'Vended credentials (SAS)',
      hint: 'Vend SAS tokens to clients.',
      kind: 'boolean',
      defaultValue: true,
      nullable: false,
    },
    {
      key: 'sas-token-validity-seconds',
      label: 'Token validity (seconds)',
      hint: 'How long SAS tokens stay valid. At most 3600 on OneLake.',
      kind: 'seconds',
      defaultValue: 3600,
      nullable: true,
      max: 3600,
    },
    LAYOUT,
  ],
  gcs: [
    {
      key: 'sts-enabled',
      label: 'Vended credentials',
      hint: 'Vend downscoped tokens to clients.',
      kind: 'boolean',
      defaultValue: true,
      nullable: false,
    },
    LAYOUT,
  ],
};

// "default" and no layout are the same layout.
function normalizeLayout(value: SettingValue): SettingValue {
  if (value && typeof value === 'object' && value.type === 'default') return null;
  return value;
}

export function sameSetting(a: SettingValue, b: SettingValue): boolean {
  const x = normalizeLayout(a ?? null);
  const y = normalizeLayout(b ?? null);
  if (x === null || y === null) return x === y;
  if (typeof x === 'object' || typeof y === 'object')
    return JSON.stringify(x) === JSON.stringify(y);
  return x === y;
}

// What the reader sees for a field: the value, or the default it falls back to.
export function effectiveSetting(field: SettingField, value: SettingValue): SettingValue {
  return value === null ? field.defaultValue : value;
}

// Why the value cannot be sent, or '' when it can.
export function settingProblem(field: SettingField, value: SettingValue): string {
  if (field.kind === 'seconds') {
    if (value === null) return field.nullable ? '' : 'Enter a number of seconds.';
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
      return 'Enter a whole number of seconds.';
    if (field.max !== undefined && value > field.max) return `At most ${field.max} seconds.`;
  }
  if (field.kind === 'layout' && value && typeof value === 'object') {
    if (value.type === 'tabular-only' && !value.tabular?.includes('{uuid}'))
      return 'The tabular template must contain {uuid}.';
    if (value.type === 'full-hierarchy') {
      if (!value.tabular?.trim()) return 'Enter a tabular template.';
      if (!value.namespace?.trim()) return 'Enter a namespace template.';
    }
  }
  return '';
}

// The request body for a set of edits: the storage type and only those keys.
// A default layout goes as `null`, which the server stores as "no layout".
export function settingsPatch(
  type: SettingsStorageType,
  edits: Record<string, SettingValue>,
): StorageSettings {
  const body: Record<string, unknown> = { type };
  for (const [key, value] of Object.entries(edits)) body[key] = normalizeLayout(value);
  return body as StorageSettings;
}

// --- What changed in a storage form ------------------------------------------

export interface StorageChange {
  // The settings that differ, with the value to send.
  settings: Record<string, SettingValue>;
  // A field outside the settings differs: only a full profile update, which
  // carries the credential, can save it.
  connectionChanged: boolean;
}

export const NO_STORAGE_CHANGE: StorageChange = { settings: {}, connectionChanged: false };

function settingValue(field: SettingField, raw: unknown): SettingValue {
  if (raw === undefined || raw === null || raw === '') return null;
  if (field.kind === 'seconds') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isNaN(n) ? (raw as SettingValue) : n;
  }
  return raw as SettingValue;
}

// A field the server reads as unset: missing, null, empty, false, or an empty
// list or map. Forms write each of these for "nothing" at different times.
function unsetLike(value: unknown): boolean {
  if (value === undefined || value === null || value === '' || value === false) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value as object).length === 0;
  return false;
}

function stableJson(value: unknown): string {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

// Compares a form's own fields before and after editing. The forms drop the
// fields of a switched-off path from what they send, so comparing what they
// send would read "STS off" as a changed role ARN; their own fields keep it.
export function profileChange(
  type: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): StorageChange {
  const fields = STORAGE_SETTING_FIELDS[type as SettingsStorageType] ?? [];
  const settingKeys = new Set(fields.map((f) => f.key));
  const settings: Record<string, SettingValue> = {};
  for (const field of fields) {
    const a = settingValue(field, before[field.key]);
    const b = settingValue(field, after[field.key]);
    if (!sameSetting(effectiveSetting(field, a), effectiveSetting(field, b)))
      settings[field.key] = b;
  }
  let connectionChanged = false;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key === 'type' || settingKeys.has(key)) continue;
    const a = before[key];
    const b = after[key];
    if (unsetLike(a) && unsetLike(b)) continue;
    if (stableJson(a) !== stableJson(b)) {
      connectionChanged = true;
      break;
    }
  }
  return { settings, connectionChanged };
}

// The first setting that cannot be sent, as "Label: reason"; '' when all can.
export function settingsProblem(type: string, settings: Record<string, SettingValue>): string {
  for (const field of STORAGE_SETTING_FIELDS[type as SettingsStorageType] ?? []) {
    if (!(field.key in settings)) continue;
    const problem = settingProblem(field, settings[field.key]);
    if (problem) return `${field.label}: ${problem}`;
  }
  return '';
}

// --- Saving errors -------------------------------------------------------------

export function isNetworkError(error: unknown): boolean {
  const message = (error as { message?: string })?.message ?? String(error ?? '');
  return error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(message);
}

// A failed access test names the check that failed and, in its stack, every
// other one; all of them are about the storage, so all are shown.
export function storageValidationMessage(error: unknown): string {
  const model = (error as { error?: { message?: string; stack?: string[] } })?.error;
  if (!model?.message?.startsWith('Storage validation failed')) return '';
  const others = (model.stack ?? []).filter((line) => line.startsWith('Also failed'));
  return [model.message, ...others].join(' ');
}

export const SETTINGS_UNREACHABLE =
  'Could not reach the server to save the storage settings. Servers older than Lakekeeper 0.16 cannot change settings without the credential: enter the credential and save again.';

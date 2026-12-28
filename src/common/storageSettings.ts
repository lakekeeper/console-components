import type {
  StorageLayout,
  StorageProfile,
  StorageSettings,
  StorageCredentialType,
} from '@/gen/management/types.gen';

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

export function settingFields(profile: StorageProfile | undefined): SettingField[] {
  if (!profile) return [];
  return STORAGE_SETTING_FIELDS[profile.type as SettingsStorageType] ?? [];
}

// A Cloudflare R2 or Alibaba Cloud OSS credential vends only through STS, so the
// server keeps `sts-enabled` on whatever is sent.
export function stsFixedOn(credentialType: StorageCredentialType | null | undefined): string {
  if (!credentialType || credentialType.type !== 's3') return '';
  if (credentialType['credential-type'] === 'cloudflare-r2')
    return 'Always on with a Cloudflare R2 credential.';
  if (credentialType['credential-type'] === 'aliyun-oss')
    return 'Always on with an Alibaba Cloud OSS credential.';
  return '';
}

// The stored value; a missing field and `null` both mean "the default".
export function storedSetting(profile: StorageProfile | undefined, key: string): SettingValue {
  const value = (profile as Record<string, unknown> | undefined)?.[key];
  return value === undefined ? null : (value as SettingValue);
}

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

// --- Connection --------------------------------------------------------------

const ACRONYMS: Record<string, string> = {
  arn: 'ARN',
  sts: 'STS',
  kms: 'KMS',
  id: 'ID',
  url: 'URL',
  aws: 'AWS',
  md5: 'MD5',
  sas: 'SAS',
  s3: 'S3',
};

export function humanizeKey(key: string): string {
  const words = key.split('-').map((w) => ACRONYMS[w] ?? w);
  const first = words[0] ?? '';
  words[0] = first === first.toUpperCase() ? first : first.charAt(0).toUpperCase() + first.slice(1);
  return words.join(' ');
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '';
    return entries.map(([k, v]) => `${k}=${String(v)}`).join(', ');
  }
  return String(value);
}

// The profile fields that are not settings, as label/value pairs. Empty fields are
// left out: an empty row reads as a value waiting to be filled in.
export function connectionFields(
  profile: StorageProfile | undefined,
): { key: string; label: string; value: string }[] {
  if (!profile) return [];
  const settings = new Set(settingFields(profile).map((f) => f.key));
  return Object.entries(profile as Record<string, unknown>)
    .filter(([key]) => key !== 'type' && !settings.has(key))
    .map(([key, value]) => ({ key, label: humanizeKey(key), value: displayValue(value) }))
    .filter((row) => row.value !== '');
}

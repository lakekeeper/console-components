import { describe, expect, it } from 'vitest';
import {
  isNetworkError,
  profileChange,
  sameSetting,
  settingProblem,
  settingsPatch,
  settingsProblem,
  storageValidationMessage,
  STORAGE_SETTING_FIELDS,
} from './storageSettings';

const field = (type: keyof typeof STORAGE_SETTING_FIELDS, key: string) =>
  STORAGE_SETTING_FIELDS[type].find((f) => f.key === key)!;

describe('storage settings catalogue', () => {
  it('lists the settings of each storage type as the docs do', () => {
    const keys = (t: keyof typeof STORAGE_SETTING_FIELDS) =>
      STORAGE_SETTING_FIELDS[t].map((f) => f.key).sort();
    expect(keys('s3')).toEqual(
      [
        'sts-enabled',
        'sts-token-validity-seconds',
        'sts-session-policy-principal',
        'remote-signing-enabled',
        'allow-object-tagging',
        'allow-alternative-protocols',
        'push-s3-delete-disabled',
        'storage-layout',
      ].sort(),
    );
    expect(keys('stackit')).toEqual(
      [
        'sts-enabled',
        'sts-token-validity-seconds',
        'remote-signing-enabled',
        'push-s3-delete-disabled',
        'storage-layout',
      ].sort(),
    );
    expect(keys('adls')).toEqual(
      [
        'sas-enabled',
        'sas-token-validity-seconds',
        'allow-alternative-protocols',
        'storage-layout',
      ].sort(),
    );
    expect(keys('onelake')).toEqual(
      ['sas-enabled', 'sas-token-validity-seconds', 'storage-layout'].sort(),
    );
    expect(keys('gcs')).toEqual(['sts-enabled', 'storage-layout'].sort());
  });

  it('marks exactly the settings that accept null', () => {
    const nullable = Object.fromEntries(
      Object.entries(STORAGE_SETTING_FIELDS).map(([t, fs]) => [
        t,
        fs.filter((f) => f.nullable).map((f) => f.key),
      ]),
    );
    expect(nullable.s3.sort()).toEqual(
      [
        'storage-layout',
        'sts-session-policy-principal',
        'allow-object-tagging',
        'allow-alternative-protocols',
      ].sort(),
    );
    // allow-alternative-protocols takes null on S3 only.
    expect(nullable.adls.sort()).toEqual(['sas-token-validity-seconds', 'storage-layout'].sort());
    expect(nullable.gcs).toEqual(['storage-layout']);
  });

  it('has no settings for an unknown type', () => {
    expect(profileChange('other', {}, { a: 1 }).settings).toEqual({});
  });
});

describe('values', () => {
  it('treats a missing field, null and the default layout as the same', () => {
    expect(sameSetting(null, { type: 'default' })).toBe(true);
    expect(sameSetting({ type: 'tabular-only', tabular: '{uuid}' }, null)).toBe(false);
    expect(
      sameSetting(
        { type: 'tabular-only', tabular: 'a-{uuid}' },
        { type: 'tabular-only', tabular: 'a-{uuid}' },
      ),
    ).toBe(true);
    expect(sameSetting(false, null)).toBe(false);
  });

  it('refuses what the server would refuse', () => {
    const adls = field('adls', 'sas-token-validity-seconds');
    expect(settingProblem(adls, null)).toBe('');
    expect(settingProblem(adls, 604801)).toBe('At most 604800 seconds.');
    expect(settingProblem(field('onelake', 'sas-token-validity-seconds'), 3601)).toBe(
      'At most 3600 seconds.',
    );
    const sts = field('s3', 'sts-token-validity-seconds');
    expect(settingProblem(sts, null)).toBe('Enter a number of seconds.');
    expect(settingProblem(sts, 1.5)).toBe('Enter a whole number of seconds.');
    expect(settingProblem(sts, NaN)).toBe('Enter a whole number of seconds.');
    const layout = field('s3', 'storage-layout');
    expect(settingProblem(layout, { type: 'tabular-only', tabular: 'x' })).toMatch('{uuid}');
    expect(
      settingProblem(layout, { type: 'full-hierarchy', namespace: '', tabular: 't-{uuid}' }),
    ).toBe('Enter a namespace template.');
  });

  it('sends the type and only the edited keys, a default layout as null', () => {
    expect(
      settingsPatch('s3', {
        'sts-token-validity-seconds': 7200,
        'storage-layout': { type: 'default' },
        'allow-object-tagging': null,
      }),
    ).toEqual({
      type: 's3',
      'sts-token-validity-seconds': 7200,
      'storage-layout': null,
      'allow-object-tagging': null,
    });
  });
});

const S3 = {
  type: 's3',
  bucket: 'b',
  region: 'us-east-1',
  'sts-enabled': true,
  'sts-role-arn': 'arn:aws:iam::1:role/x',
  'sts-token-validity-seconds': 3600,
  'remote-signing-enabled': true,
  'storage-layout': { type: 'default' },
  'sts-session-tags': {},
};

describe('what a form changed', () => {
  it('finds nothing in an untouched form', () => {
    expect(profileChange('s3', S3, { ...S3 })).toEqual({ settings: {}, connectionChanged: false });
  });

  it('reports settings alone, with the value to send', () => {
    const change = profileChange('s3', S3, {
      ...S3,
      'sts-enabled': false,
      'sts-token-validity-seconds': '7200',
    });
    expect(change).toEqual({
      settings: { 'sts-enabled': false, 'sts-token-validity-seconds': 7200 },
      connectionChanged: false,
    });
  });

  it('reports a connection field', () => {
    expect(profileChange('s3', S3, { ...S3, region: 'eu-west-1' }).connectionChanged).toBe(true);
    expect(
      profileChange('s3', S3, { ...S3, 'sts-session-tags': { team: 'a' } }).connectionChanged,
    ).toBe(true);
  });

  it('reads unset values as the same', () => {
    const before = { ...S3, endpoint: null, 'path-style-access': null };
    const after = { ...S3, endpoint: '', 'path-style-access': false, 'aws-kms-key-arn': undefined };
    expect(profileChange('s3', before, after).connectionChanged).toBe(false);
  });

  it('does not count a value equal to the default as a change', () => {
    const before = { type: 'adls', 'account-name': 'a', filesystem: 'f' };
    const after = { ...before, 'sas-enabled': true, 'storage-layout': { type: 'default' } };
    expect(profileChange('adls', before, after).settings).toEqual({});
  });

  it('names the first setting that cannot be sent', () => {
    expect(settingsProblem('onelake', { 'sas-token-validity-seconds': 4000 })).toBe(
      'Token validity (seconds): At most 3600 seconds.',
    );
    expect(settingsProblem('onelake', { 'sas-token-validity-seconds': 600 })).toBe('');
  });
});

describe('save errors', () => {
  it('joins every failed access check', () => {
    const error = {
      error: {
        message: 'Storage validation failed [write]: denied',
        stack: ['Also failed [read]: denied', 'detail'],
      },
    };
    expect(storageValidationMessage(error)).toBe(
      'Storage validation failed [write]: denied Also failed [read]: denied',
    );
    expect(storageValidationMessage({ error: { message: 'Forbidden' } })).toBe('');
  });

  it('recognises a request that got no answer', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ message: 'Load failed' })).toBe(true);
    expect(isNetworkError({ error: { code: 403 } })).toBe(false);
  });
});

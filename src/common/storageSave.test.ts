import { describe, expect, it } from 'vitest';
import type { StorageCredential, StorageProfile } from '@/gen/management/types.gen';
import { storageSaveRoute } from './storageSave';

const profile = { type: 's3', bucket: 'b', region: 'eu-central-1' } as unknown as StorageProfile;
const credential = {
  type: 's3',
  'credential-type': 'access-key',
  'aws-access-key-id': 'id',
  'aws-secret-access-key': 'secret',
} as unknown as StorageCredential;

describe('storageSaveRoute', () => {
  it('updates only the credential when the profile is unchanged', () => {
    expect(
      storageSaveRoute({ 'storage-profile': profile, 'storage-credential': credential }, false),
    ).toEqual({ route: 'credential', credential });
  });

  it('sends profile and credential together when the profile changed', () => {
    expect(
      storageSaveRoute({ 'storage-profile': profile, 'storage-credential': credential }, true),
    ).toEqual({ route: 'profile', profile, credential });
  });

  it('passes "no credential" on as null on both routes', () => {
    const data = { 'storage-profile': profile, 'storage-credential': null };
    expect(storageSaveRoute(data, false)).toEqual({ route: 'credential', credential: null });
    expect(storageSaveRoute(data, true)).toEqual({ route: 'profile', profile, credential: null });
  });
});

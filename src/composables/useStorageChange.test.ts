import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { anyFilled, useStorageChange } from './useStorageChange';

function setup(keeps = true) {
  const profile = reactive<Record<string, any>>({
    type: 's3',
    bucket: 'b',
    'sts-enabled': true,
    'sts-token-validity-seconds': 3600,
  });
  const credential = reactive<Record<string, any>>({ type: 's3', 'credential-type': 'access-key' });
  const state = useStorageChange({
    raw: () => ({ ...profile }),
    credential,
    credentialTyped: () => anyFilled(credential, ['access-key-id', 'secret-access-key']),
    keepsCredential: () => keeps,
  });
  state.seal();
  return { profile, credential, ...state };
}

describe('useStorageChange', () => {
  it('keeps the stored credential while only settings change', () => {
    const s = setup();
    s.profile['sts-token-validity-seconds'] = 600;
    expect(s.change.value.settings).toEqual({ 'sts-token-validity-seconds': 600 });
    expect(s.credentialKept.value).toBe(true);
    expect(s.credentialChanged.value).toBe(false);
  });

  it('asks for the credential once the connection changes', () => {
    const s = setup();
    s.profile.bucket = 'other';
    expect(s.change.value.connectionChanged).toBe(true);
    expect(s.credentialKept.value).toBe(false);
  });

  it('counts a typed credential or another mode as a credential change', () => {
    const s = setup();
    s.credential['access-key-id'] = 'AKIA';
    expect(s.credentialChanged.value).toBe(true);
    expect(s.credentialKept.value).toBe(false);
    s.credential['access-key-id'] = '';
    s.credential['credential-type'] = 'aws-system-identity';
    expect(s.credentialChanged.value).toBe(true);
  });

  it('keeps nothing in the create flow', () => {
    expect(setup(false).credentialKept.value).toBe(false);
  });
});

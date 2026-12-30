import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import {
  anyFilled,
  freshCredentialMode,
  rebaseProfile,
  useStorageChange,
} from './useStorageChange';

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

  it('rebases onto a fresh copy, keeping the edits and the typed credential', () => {
    const s = setup();
    const defaults = { type: 's3', bucket: '', 'sts-enabled': false };
    s.profile['sts-token-validity-seconds'] = 600;
    s.credential['access-key-id'] = 'AKIA';
    rebaseProfile({
      profile: s.profile,
      defaults,
      fresh: {
        type: 's3',
        bucket: 'b',
        'sts-enabled': true,
        region: 'eu',
        'sts-token-validity-seconds': 3600,
      },
      edits: s.edits(),
      rebase: s.rebase,
    });
    // The fresh field is taken, the edited one kept and still reported as a change.
    expect(s.profile.region).toBe('eu');
    expect(s.profile['sts-token-validity-seconds']).toBe(600);
    expect(s.change.value.settings).toEqual({ 'sts-token-validity-seconds': 600 });
    expect(s.credential['access-key-id']).toBe('AKIA');
    expect(s.credentialChanged.value).toBe(true);
  });

  it('keeps the seeded credential mode across a rebase', () => {
    const s = setup();
    s.credential['credential-type'] = 'aws-system-identity';
    rebaseProfile({
      profile: s.profile,
      defaults: {},
      fresh: { ...s.profile },
      edits: s.edits(),
      rebase: s.rebase,
    });
    expect(s.credentialChanged.value).toBe(true);
  });

  it('adopts a stored mode changed on the server only when the credential is untouched', () => {
    const s = setup();
    expect(s.adoptMode('aws-system-identity')).toBe(true);
    expect(s.credential['credential-type']).toBe('aws-system-identity');
    expect(s.credentialChanged.value).toBe(false);

    const typed = setup();
    typed.credential['access-key-id'] = 'AKIA';
    expect(typed.adoptMode('aws-system-identity')).toBe(false);
    expect(typed.credential['credential-type']).toBe('access-key');
  });

  it('maps the stored credential type to a mode the form offers', () => {
    expect(freshCredentialMode(undefined, ['access-key'])).toBeUndefined();
    expect(freshCredentialMode(null, ['access-key', 'none'])).toBe('none');
    expect(freshCredentialMode(null, ['client-credentials'])).toBeUndefined();
    expect(freshCredentialMode({ 'credential-type': 'access-key' }, ['access-key'])).toBe(
      'access-key',
    );
    expect(
      freshCredentialMode({ 'credential-type': 'cloudflare-r2' }, ['access-key']),
    ).toBeUndefined();
  });
});

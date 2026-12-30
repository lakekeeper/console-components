import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createAuth, type AuthConfig } from './auth';
import { TokenType } from '@/common/enums';

const signoutRedirectMock = vi.fn();

vi.mock('oidc-client-ts', () => {
  return {
    WebStorageStateStore: vi.fn(),
    UserManager: vi.fn().mockImplementation(function () {
      return {
        signoutRedirect: signoutRedirectMock,
        signinRedirect: vi.fn(),
        signinSilent: vi.fn(),
        getUser: vi.fn(),
        removeUser: vi.fn(),
        events: {
          addUserLoaded: vi.fn(),
          addAccessTokenExpiring: vi.fn(),
          addAccessTokenExpired: vi.fn(),
          addSilentRenewError: vi.fn(),
          addUserSignedOut: vi.fn(),
        },
      };
    }),
  };
});

vi.mock('@/stores/user', () => ({
  useUserStore: () => ({
    setUser: vi.fn(),
    unsetUser: vi.fn(),
  }),
}));

const baseConfig: AuthConfig = {
  idpAuthority: 'https://dex.example.com',
  idpClientId: 'lakekeeper',
  idpRedirectPath: '/callback',
  idpScope: 'openid profile email',
  idpResource: '',
  idpLogoutRedirectPath: '/logout',
  idpTokenType: TokenType.ACCESS_TOKEN,
  baseUrlPrefix: '',
  enabledAuthentication: true,
};

describe('createAuth signOut', () => {
  beforeEach(() => {
    signoutRedirectMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('rethrows and clears local auth state when signoutRedirect fails (e.g. no end_session_endpoint)', async () => {
    const err = new Error('No end session endpoint');
    signoutRedirectMock.mockRejectedValueOnce(err);

    const auth = createAuth(baseConfig).useAuth();
    auth.access_token.value = 'token-123';
    auth.isAuthenticated.value = true;

    await expect(auth.signOut()).rejects.toThrow('No end session endpoint');
    expect(auth.access_token.value).toBe('');
    expect(auth.isAuthenticated.value).toBe(false);
  });

  it('clears local auth state when signoutRedirect succeeds', async () => {
    signoutRedirectMock.mockResolvedValueOnce(undefined);

    const auth = createAuth(baseConfig).useAuth();
    auth.access_token.value = 'token-123';
    auth.isAuthenticated.value = true;

    await expect(auth.signOut()).resolves.toBeUndefined();
    expect(auth.access_token.value).toBe('');
    expect(auth.isAuthenticated.value).toBe(false);
  });
});

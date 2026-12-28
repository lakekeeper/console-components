import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WarehouseStorageSettings from './WarehouseStorageSettings.vue';

const api = { updateStorageSettings: vi.fn() };
const snackbar = vi.fn();

vi.mock('@/plugins/functions', () => ({
  useFunctions: () => ({
    updateStorageSettings: (...args: unknown[]) => api.updateStorageSettings(...args),
  }),
}));
vi.mock('@/stores/visual', () => ({
  useVisualStore: () => ({ setSnackbarMsg: snackbar }),
}));

const WH_ID = '11111111-1111-1111-1111-111111111111';

function warehouse(profile: Record<string, unknown>, credentialType: unknown = null) {
  return {
    id: WH_ID,
    'warehouse-id': WH_ID,
    name: 'wh',
    'storage-profile': { type: 's3', bucket: 'b', region: 'eu', ...profile },
    'storage-credential-type': credentialType,
  } as never;
}

function mountCard(profile: Record<string, unknown> = {}, credentialType: unknown = null) {
  return mount(WarehouseStorageSettings, {
    props: { warehouse: warehouse(profile, credentialType), editable: true },
  });
}

type State = {
  fields: { key: string }[];
  edit: (f: { key: string }, v: unknown) => void;
  undo: (k: string) => void;
  save: (keys: string[]) => Promise<void>;
  changedKeys: string[];
  fieldErrors: Record<string, string>;
  cardError: string;
  conflict: boolean;
  stsFixed: string;
  canSaveAll: boolean;
};
const state = (w: ReturnType<typeof mountCard>) => (w.vm as any).$.setupState as State;
const f = (s: State, key: string) => s.fields.find((x) => x.key === key)!;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('WarehouseStorageSettings', () => {
  it('saves one setting with only its key', async () => {
    const w = mountCard({ 'sts-token-validity-seconds': 3600 });
    const s = state(w);
    s.edit(f(s, 'sts-token-validity-seconds'), 7200);
    s.edit(f(s, 'remote-signing-enabled'), false);
    expect(s.changedKeys.sort()).toEqual(['remote-signing-enabled', 'sts-token-validity-seconds']);
    api.updateStorageSettings.mockResolvedValue(warehouse({ 'sts-token-validity-seconds': 7200 }));
    await s.save(['sts-token-validity-seconds']);
    expect(api.updateStorageSettings).toHaveBeenCalledWith(
      WH_ID,
      { type: 's3', 'sts-token-validity-seconds': 7200 },
      false,
    );
    // The other edit stays; the saved one is now the stored value.
    expect(s.changedKeys).toEqual(['remote-signing-enabled']);
    expect(w.emitted('saved')).toHaveLength(1);
  });

  it('saves every change in one request', async () => {
    const w = mountCard({ 'allow-object-tagging': true });
    const s = state(w);
    s.edit(f(s, 'allow-object-tagging'), null);
    s.edit(f(s, 'sts-enabled'), true);
    api.updateStorageSettings.mockResolvedValue(warehouse({ 'sts-enabled': true }));
    await s.save(s.changedKeys);
    expect(api.updateStorageSettings).toHaveBeenCalledTimes(1);
    expect(api.updateStorageSettings.mock.calls[0][1]).toEqual({
      type: 's3',
      'allow-object-tagging': null,
      'sts-enabled': true,
    });
  });

  it('drops an edit that returns to the stored value', () => {
    const s = state(mountCard({ 'sts-enabled': true }));
    s.edit(f(s, 'sts-enabled'), false);
    s.edit(f(s, 'sts-enabled'), true);
    expect(s.changedKeys).toEqual([]);
  });

  it('blocks the batch save while a value is invalid', () => {
    const s = state(mountCard());
    s.edit(f(s, 'sts-token-validity-seconds'), -1);
    expect(s.canSaveAll).toBe(false);
  });

  it('says a refused single save beside its row', async () => {
    const s = state(mountCard());
    s.edit(f(s, 'sts-token-validity-seconds'), 99);
    api.updateStorageSettings.mockRejectedValue({
      error: { code: 400, message: 'Token validity too short' },
    });
    await s.save(['sts-token-validity-seconds']);
    expect(s.fieldErrors['sts-token-validity-seconds']).toMatch('Token validity too short');
    expect(s.cardError).toBe('');
    expect(s.changedKeys).toEqual(['sts-token-validity-seconds']);
  });

  it('puts a failed storage access test on the card, with every failed check', async () => {
    const s = state(mountCard());
    s.edit(f(s, 'sts-enabled'), true);
    api.updateStorageSettings.mockRejectedValue({
      error: {
        code: 400,
        message: 'Storage validation failed [vended-credentials]: AccessDenied',
        stack: ['Also failed [read-write]: nope', 'internal detail'],
      },
    });
    await s.save(['sts-enabled']);
    expect(s.cardError).toBe(
      'Storage validation failed [vended-credentials]: AccessDenied Also failed [read-write]: nope',
    );
    expect(s.fieldErrors['sts-enabled']).toBeUndefined();
  });

  it('says an unreachable or older server on the card', async () => {
    const s = state(mountCard());
    s.edit(f(s, 'sts-enabled'), true);
    api.updateStorageSettings.mockRejectedValue(new TypeError('Failed to fetch'));
    await s.save(['sts-enabled']);
    expect(s.cardError).toMatch('Could not reach the server');
    expect(s.fieldErrors['sts-enabled']).toBeUndefined();
    expect(s.changedKeys).toEqual(['sts-enabled']);
  });

  it('on a conflict asks for a reload and keeps the edits', async () => {
    const w = mountCard();
    const s = state(w);
    s.edit(f(s, 'remote-signing-enabled'), false);
    api.updateStorageSettings.mockRejectedValue({ error: { code: 409, message: 'changed' } });
    await s.save(['remote-signing-enabled']);
    expect(s.conflict).toBe(true);
    expect(w.emitted('stale')).toHaveLength(1);
    // The re-read lands; the edit is still there to save again.
    await w.setProps({ warehouse: warehouse({ 'sts-enabled': true }) });
    await nextTick();
    expect(s.changedKeys).toEqual(['remote-signing-enabled']);
  });

  it('shows STS as fixed for an R2 credential', () => {
    const s = state(mountCard({}, { type: 's3', 'credential-type': 'cloudflare-r2' }));
    expect(s.stsFixed).toMatch('Cloudflare R2');
  });
});

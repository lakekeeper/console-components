import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import WarehouseStorageFormStackit from './WarehouseStorageFormStackit.vue';

const passThrough = { template: '<div><slot /></div>' };
const profile = { type: 'stackit', bucket: 'my-bucket', region: 'eu01', 'sts-enabled': false };

function mountSeeded(seed: Record<string, unknown>) {
  return mount(WarehouseStorageFormStackit, {
    props: { initial: seed } as never,
    global: {
      stubs: {
        'v-expansion-panels': passThrough,
        'v-expansion-panel': passThrough,
        'v-expansion-panel-text': passThrough,
        'v-row': passThrough,
        'v-col': passThrough,
      },
    },
  });
}
type Exposed = {
  getData: () => { 'storage-credential': unknown };
  isComplete: boolean;
  missingInput: string;
};
const exposed = (w: ReturnType<typeof mountSeeded>) => w.vm as unknown as Exposed;

describe('WarehouseStorageFormStackit imported credential', () => {
  it('restores No credential from an explicit null', async () => {
    const w = mountSeeded({ 'storage-profile': profile, 'storage-credential': null });
    await nextTick();
    expect(exposed(w).getData()['storage-credential']).toBeNull();
    expect(exposed(w).missingInput).toBe('');
  });

  it('keeps the access-key default when the config leaves the credential out', async () => {
    const w = mountSeeded({ 'storage-profile': profile });
    await nextTick();
    expect(exposed(w).missingInput).toBe('the credential');
  });

  it('names a missing region before the credential', async () => {
    const w = mountSeeded({ 'storage-profile': { ...profile, region: '' } });
    await nextTick();
    expect(exposed(w).missingInput).toBe('the region');
  });
});

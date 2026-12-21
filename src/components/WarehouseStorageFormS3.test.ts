import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import WarehouseStorageFormS3 from './WarehouseStorageFormS3.vue';

vi.mock('../stores/visual', () => ({
  useVisualStore: () => ({ getServerInfo: () => ({}) }),
}));

// Tests run without Vuetify, so its wrappers would swallow their slots.
const passThrough = { template: '<div><slot /></div>' };
const SwitchStub = {
  name: 'VSwitch',
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: '<div class="switch-stub" />',
};

function mountForm(initial: Record<string, unknown> | null) {
  return mount(WarehouseStorageFormS3, {
    props: { flavor: 'aws', initial: initial && { 'storage-profile': initial } },
    global: {
      stubs: {
        'v-expansion-panels': passThrough,
        'v-expansion-panel': passThrough,
        'v-expansion-panel-text': passThrough,
        'v-row': passThrough,
        'v-col': passThrough,
        'v-switch': SwitchStub,
      },
    },
  });
}

async function toggle(wrapper: ReturnType<typeof mountForm>, label: string, value: boolean) {
  const sw = wrapper.findAllComponents(SwitchStub).find((s) => s.props('label') === label);
  sw!.vm.$emit('update:modelValue', value);
  await nextTick();
}

function lastDirty(wrapper: ReturnType<typeof mountForm>) {
  return wrapper.emitted('dirty')?.at(-1)?.[0];
}

describe('WarehouseStorageFormS3 dirty state', () => {
  it('is clean again after a flag of a new profile is switched on and off', async () => {
    const wrapper = mountForm({ type: 's3', bucket: 'b', region: 'eu-central-1' });
    await toggle(wrapper, 'Allow object tagging', true);
    expect(lastDirty(wrapper)).toBe(true);
    await toggle(wrapper, 'Allow object tagging', false);
    expect(lastDirty(wrapper)).toBe(false);
  });

  it('is clean again after a null flag of an existing profile is switched on and off', async () => {
    const wrapper = mountForm({
      type: 's3',
      bucket: 'b',
      region: 'eu-central-1',
      'path-style-access': null,
    });
    await toggle(wrapper, 'Path style access', true);
    expect(lastDirty(wrapper)).toBe(true);
    await toggle(wrapper, 'Path style access', false);
    expect(lastDirty(wrapper)).toBe(false);
  });

  it('stays dirty after remote signing is switched off', async () => {
    const wrapper = mountForm({ type: 's3', bucket: 'b', region: 'eu-central-1' });
    await toggle(wrapper, 'Remote signing', false);
    expect(lastDirty(wrapper)).toBe(true);
  });
});

function mountSeeded(flavor: string, seed: Record<string, unknown>) {
  return mount(WarehouseStorageFormS3, {
    props: { flavor, initial: seed } as never,
    global: {
      stubs: {
        'v-expansion-panels': passThrough,
        'v-expansion-panel': passThrough,
        'v-expansion-panel-text': passThrough,
        'v-row': passThrough,
        'v-col': passThrough,
        'v-switch': SwitchStub,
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
const profile = { type: 's3', bucket: 'b', region: 'eu-central-1', flavor: 'aws' };

describe('WarehouseStorageFormS3 imported credential', () => {
  it('restores No credential from an explicit null', async () => {
    const w = mountSeeded('aws', { 'storage-profile': profile, 'storage-credential': null });
    await nextTick();
    expect(exposed(w).getData()['storage-credential']).toBeNull();
    expect(exposed(w).isComplete).toBe(true);
  });

  it('keeps the access-key default when the config leaves the credential out', async () => {
    const w = mountSeeded('aws', { 'storage-profile': profile });
    await nextTick();
    expect(exposed(w).getData()['storage-credential']).toMatchObject({
      'credential-type': 'access-key',
    });
  });

  it('keeps a provider without No credential on its own mode', async () => {
    const w = mountSeeded('cloudflare-r2', {
      'storage-profile': { ...profile, flavor: 's3-compat' },
      'storage-credential': null,
    });
    await nextTick();
    expect(exposed(w).getData()['storage-credential']).toMatchObject({
      'credential-type': 'cloudflare-r2',
    });
  });
});

describe('WarehouseStorageFormS3 missing input', () => {
  it('names the first missing profile field', async () => {
    const w = mountSeeded('aws', {
      'storage-profile': { ...profile, bucket: '' },
      'storage-credential': null,
    });
    await nextTick();
    expect(exposed(w).missingInput).toBe('the bucket');
    expect(exposed(w).isComplete).toBe(false);
  });

  it('names the credential when only it is missing', async () => {
    const w = mountSeeded('aws', { 'storage-profile': profile });
    await nextTick();
    expect(exposed(w).missingInput).toBe('the credential');
  });

  it('is empty when nothing is missing', async () => {
    const w = mountSeeded('aws', {
      'storage-profile': profile,
      'storage-credential': {
        type: 's3',
        'credential-type': 'access-key',
        'access-key-id': 'a',
        'secret-access-key': 's',
      },
    });
    await nextTick();
    expect(exposed(w).missingInput).toBe('');
  });
});

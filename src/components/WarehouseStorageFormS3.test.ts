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

import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import DeleteDialog from './DeleteDialog.vue';

// Vuetify is not installed in this environment: pass-through stubs keep the
// dialog body rendered, and the switch stub is a plain checkbox.
const passThrough = { template: '<div><slot /></div>' };
const SwitchStub = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template:
    '<div class="switch"><input type="checkbox" :checked="modelValue" ' +
    '@change="$emit(\'update:modelValue\', $event.target.checked)" /><slot name="label" /></div>',
};
const TextFieldStub = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template:
    '<input class="name" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
};
const ButtonStub = {
  props: ['text'],
  emits: ['click'],
  template: '<button @click="$emit(\'click\')">{{ text }}<slot /></button>',
};

function mountDialog(type: string) {
  return mount(DeleteDialog, {
    props: { type, name: 'x' },
    global: {
      stubs: {
        'v-dialog': passThrough,
        'v-card': passThrough,
        'v-card-text': passThrough,
        'v-card-actions': passThrough,
        'v-row': passThrough,
        'v-col': passThrough,
        'v-alert': passThrough,
        'v-switch': SwitchStub,
        'v-checkbox': SwitchStub,
        'v-sheet': passThrough,
        'v-divider': true,
        'v-btn': ButtonStub,
        'v-text-field': TextFieldStub,
        CopyableName: true,
      },
    },
  });
}

async function confirmDeletion(w: ReturnType<typeof mountDialog>) {
  await w.find('input.name').setValue('x');
  await w
    .findAll('button')
    .find((b) => b.text() === 'Confirm')!
    .trigger('click');
}

describe('DeleteDialog generic table', () => {
  it('offers purge and force, and keeps the files by default', async () => {
    const w = mountDialog('generic-table');
    expect(w.findAll('.switch')).toHaveLength(2);
    expect(w.text()).toContain('The files under the location of the generic table are kept');
    await confirmDeletion(w);
    expect(w.emitted('deleteTableWithOptions')?.[0]).toEqual([
      { force: false, purgeRequested: false },
    ]);
  });

  it('sends purge when it is switched on', async () => {
    const w = mountDialog('generic-table');
    await w.findAll('.switch input')[1].setValue(true);
    expect(w.text()).toContain('Delete all files under the location of the generic table');
    await confirmDeletion(w);
    expect(w.emitted('deleteTableWithOptions')?.[0]).toEqual([
      { force: false, purgeRequested: true },
    ]);
  });
});

describe('DeleteDialog namespace', () => {
  it('discloses what a recursive delete does to soft-deleted content', async () => {
    const w = mountDialog('namespace');
    expect(w.text()).not.toContain('can no longer be restored');
    // recursive, purge, force
    await w.findAll('.switch input')[0].setValue(true);
    expect(w.text()).toContain('can no longer be restored');
    expect(w.text()).toContain('even with Purge off');
  });

  it('sends the choice made', async () => {
    const w = mountDialog('namespace');
    await w.findAll('.switch input')[0].setValue(true);
    await w.findAll('.switch input')[2].setValue(true);
    await confirmDeletion(w);
    expect(w.emitted('deleteWithOptions')?.[0]).toEqual([
      { force: true, recursive: true, purge: false },
    ]);
  });
});

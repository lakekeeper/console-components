import { computed, ref } from 'vue';
import { NO_STORAGE_CHANGE, profileChange, type StorageChange } from '@/common/storageSettings';

// What a storage form of an existing warehouse has changed, and so how it can be
// saved: settings alone go without the credential, while a connection field or
// a new credential needs the whole profile with the credential.
//
// `raw` gives the form's own fields (with the layout it builds), not what it
// sends: the forms drop the fields of a switched-off path from the payload.
export function useStorageChange(opts: {
  raw: () => Record<string, unknown>;
  credential: Record<string, any>;
  // Something is typed into the credential inputs of the mode on screen.
  credentialTyped: () => boolean;
  // An existing warehouse, whose stored credential can be kept.
  keepsCredential: () => boolean;
}) {
  const baseline = ref<Record<string, unknown> | null>(null);
  const seededMode = ref('');

  // Call once the form shows what is stored.
  function seal() {
    baseline.value = JSON.parse(JSON.stringify(opts.raw()));
    seededMode.value = String(opts.credential['credential-type'] ?? '');
  }

  const change = computed<StorageChange>(() => {
    if (!baseline.value) return NO_STORAGE_CHANGE;
    return profileChange(String(baseline.value.type ?? ''), baseline.value, opts.raw());
  });

  // Another credential mode, or something typed into the credential inputs.
  const credentialChanged = computed(
    () =>
      !!baseline.value &&
      (String(opts.credential['credential-type'] ?? '') !== seededMode.value ||
        opts.credentialTyped()),
  );

  // The stored credential stays and nothing asks for it: an existing warehouse
  // whose connection and credential are untouched.
  const credentialKept = computed(
    () =>
      opts.keepsCredential() &&
      !!baseline.value &&
      !change.value.connectionChanged &&
      !credentialChanged.value,
  );

  return { seal, change, credentialChanged, credentialKept };
}

export const KEPT_CREDENTIAL_NOTE =
  'The stored credential is kept. Enter one only to replace it; changing the connection needs it.';

// Whether any of the named inputs holds a value.
export function anyFilled(source: Record<string, any>, keys: string[]): boolean {
  return keys.some((k) => source[k] !== undefined && source[k] !== null && source[k] !== '');
}

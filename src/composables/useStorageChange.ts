import { computed, ref } from 'vue';
import { NO_CREDENTIAL } from '@/common/storageSave';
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

  // The fields the reader has changed against the baseline, keyed as `raw` gives
  // them; a field taken away reads as undefined.
  function edits(): Record<string, unknown> {
    const base = baseline.value;
    if (!base) return {};
    const now = opts.raw();
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(base), ...Object.keys(now)])) {
      if (JSON.stringify(base[key]) !== JSON.stringify(now[key])) out[key] = now[key];
    }
    return out;
  }

  // A fresh server copy is now in the form: compare against it from here on. The
  // credential mode stays the seeded one, since the server never returns what
  // was typed.
  function rebase() {
    baseline.value = JSON.parse(JSON.stringify(opts.raw()));
  }

  // The stored credential mode changed on the server. A reader who left the
  // credential alone now sees the stored one; a changed mode or a typed
  // credential stays as it is.
  function adoptMode(mode: string | undefined): boolean {
    if (!mode || !baseline.value || credentialChanged.value) return false;
    opts.credential['credential-type'] = mode;
    seededMode.value = mode;
    return true;
  }

  return { seal, change, credentialChanged, credentialKept, edits, rebase, adoptMode };
}

// The mode a form shows for a warehouse's `storage-credential-type`: null is a
// warehouse without a credential, undefined says nothing (an older server), and a
// mode the form does not offer is left alone.
export function freshCredentialMode(
  stored: { 'credential-type'?: string } | null | undefined,
  offered: string[],
): string | undefined {
  if (stored === undefined) return undefined;
  const mode = stored === null ? NO_CREDENTIAL : stored['credential-type'];
  return mode && offered.includes(mode) ? mode : undefined;
}

// Puts a fresh server profile into a form whose reader is mid-edit: the form's
// fields become the defaults plus the fresh copy, then `rebase` moves the
// baselines there, and the reader's own edits go back on top. Fields a form
// keeps outside `profile` (layout, session tags) are restored by `restore`.
export function rebaseProfile(opts: {
  profile: Record<string, any>;
  defaults: Record<string, any>;
  fresh: Record<string, any>;
  edits: Record<string, unknown>;
  rebase: () => void;
  restore?: Record<string, (value: any) => void>;
}) {
  const { profile, restore = {} } = opts;
  for (const key of Object.keys(profile)) delete profile[key];
  Object.assign(profile, JSON.parse(JSON.stringify({ ...opts.defaults, ...opts.fresh })));
  for (const key of Object.keys(restore)) restore[key](profile[key]);
  opts.rebase();
  for (const [key, value] of Object.entries(opts.edits)) {
    if (restore[key]) restore[key](value);
    else if (value === undefined) delete profile[key];
    else profile[key] = value;
  }
}

export const KEPT_CREDENTIAL_NOTE =
  'The stored credential is kept. Enter one only to replace it; changing the connection needs it.';

// Whether any of the named inputs holds a value.
export function anyFilled(source: Record<string, any>, keys: string[]): boolean {
  return keys.some((k) => source[k] !== undefined && source[k] !== null && source[k] !== '');
}

import type { StorageCredential, StorageProfile } from '@/gen/management/types.gen';

// The credential mode a storage form shows for a warehouse that keeps no
// credential. It never reaches the API: the form sends `null` instead.
export const NO_CREDENTIAL = 'none';

// What a storage form's `missingInput` names when only the credential is left
// to fill in: the dialog words that case itself.
export const CREDENTIAL_MISSING = 'the credential';

// A warehouse's storage changes through one of two endpoints. A profile update
// replaces the credential with the one it is sent, so it always carries the
// credential, or `null` for none. A credential update leaves the profile alone.
export type StorageSave =
  | { route: 'credential'; credential: StorageCredential | null }
  | { route: 'profile'; profile: StorageProfile; credential: StorageCredential | null };

export function storageSaveRoute(
  data: { 'storage-profile': StorageProfile; 'storage-credential': StorageCredential | null },
  profileChanged: boolean,
): StorageSave {
  const credential = data['storage-credential'] ?? null;
  if (!profileChanged) return { route: 'credential', credential };
  return { route: 'profile', profile: data['storage-profile'], credential };
}

// What a read-only storage form shows in place of the credential fields: the API
// never returns a credential, so empty inputs would only invite typing one.
export function credentialNote(mode: string, title: string): string {
  if (mode === NO_CREDENTIAL) return 'No credential: Lakekeeper stores none for this warehouse.';
  if (mode.endsWith('system-identity'))
    return `${title}: Lakekeeper uses the identity configured on its server.`;
  return `${title}: the credential is stored write-only and never shown.`;
}

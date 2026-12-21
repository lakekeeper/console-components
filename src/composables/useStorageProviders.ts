import { computed, inject } from 'vue';
import type { ComputedRef } from 'vue';
import { useVisualStore } from '../stores/visual';
import {
  applyStorageProviderPreferences,
  type StorageProviderValue,
} from '../common/storageProviderOrder';
import cfIcon from '@/assets/cf.svg';
import oneLakeIcon from '@/assets/onelake.png';
import aliyunIcon from '@/assets/aliyun.svg';
import stackitLightIcon from '@/assets/stackit-mark.svg';
import stackitDarkIcon from '@/assets/stackit-mark-dark.svg';

/**
 * One storage provider as a rail entry shows it: a 20×20 logo (`img`) or an mdi
 * icon with its colour, and the title. Every rail that lists storage providers
 * (Create warehouse, Lakekeeper+ Backup & Recovery) takes them from here, so they
 * look, sort and hide the same everywhere.
 */
export interface StorageProviderOption {
  value: StorageProviderValue;
  title: string;
  icon?: string;
  color?: string;
  img?: string;
}

/**
 * Every provider Lakekeeper supports, in the library's own order. The four s3
 * flavours are one form under the hood, but each stays visible: collapsing them
 * would hide half the providers Lakekeeper supports.
 */
export function useStorageProviders(): ComputedRef<StorageProviderOption[]> {
  const visual = useVisualStore();
  // The rail slot is 20x20, so this is the square mark rather than the
  // wordmark. It is ink-on-transparent, so it needs the light/dark pair — the
  // only reason the list is computed.
  const stackitIcon = computed(() => (visual.themeLight ? stackitLightIcon : stackitDarkIcon));
  return computed<StorageProviderOption[]>(() => [
    { value: 'S3', title: 'AWS S3', icon: 'mdi-aws', color: 'orange' },
    { value: 'STACKIT', title: 'STACKIT', img: stackitIcon.value },
    { value: 'AZURE', title: 'Azure ADLS', icon: 'mdi-microsoft-azure', color: 'primary' },
    { value: 'ONELAKE', title: 'OneLake', img: oneLakeIcon },
    { value: 'S3_COMPAT', title: 'S3 Compatible', icon: 'mdi-bucket-outline', color: 'primary' },
    { value: 'GCS', title: 'Google Cloud', icon: 'mdi-google-cloud', color: 'info' },
    { value: 'R2', title: 'Cloudflare R2', img: cfIcon },
    { value: 'ALIYUN_OSS', title: 'Alibaba OSS', img: aliyunIcon },
  ]);
}

/**
 * The providers a rail offers for new storage: the deployment's order and
 * hidden hints applied (LAKEKEEPER__UI__STORAGE_PROVIDERS_ORDER / _HIDDEN).
 * Only the enterprise app injects the hints, so in the OSS console this is the
 * full list in the library's order. Call it during setup: it injects
 * `appConfig`.
 */
export function useOfferedStorageProviders(
  providers: ComputedRef<StorageProviderOption[]> = useStorageProviders(),
): ComputedRef<StorageProviderOption[]> {
  const appConfig = inject<{
    edition?: string;
    storageProvidersOrder?: string;
    storageProvidersHidden?: string;
  } | null>('appConfig', null);
  return computed(() =>
    appConfig?.edition === 'enterprise'
      ? applyStorageProviderPreferences(
          providers.value,
          appConfig.storageProvidersOrder,
          appConfig.storageProvidersHidden,
        )
      : [...providers.value],
  );
}

import { clearCatalogCache } from '@/engine/api/catalog';
import { clearEditorsPicksCache } from '@/engine/api/editors-picks';
import { clearEntityCache } from '@/engine/api/entities';
import { clearSearchCache } from '@/engine/api/search';
import { subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { clearQueries } from '@/features/shared/useQuery';

export const watchMetadataSource = (): (() => void) =>
    subscribeSetting(SETTINGS.mdbMetadata, () => {
        clearCatalogCache();
        clearEditorsPicksCache();
        clearEntityCache();
        clearSearchCache();
        clearQueries();
    });

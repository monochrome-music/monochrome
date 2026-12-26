import { afterEach, expect, test } from 'vitest';
import { pageCache } from '@/engine/api/entities';
import { setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { ArtistPage } from '@/engine/types';
import { watchMetadataSource } from './metadataSource';

afterEach(() => localStorage.clear());

test('switching the metadata source drops saved pages', () => {
    const stop = watchMetadataSource();
    pageCache.artists.set('a', {} as ArtistPage);
    setSetting(SETTINGS.mdbMetadata, true);
    expect(pageCache.artists.get('a')).toBeUndefined();
    stop();
});

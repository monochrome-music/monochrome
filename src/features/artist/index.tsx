import { useEffect, useEffectEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'wouter';
import { getArtist } from '@/engine/api/catalog';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { ArtistPage as ArtistData } from '@/engine/types';
import { LoadError, useQuery } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { PageSkeleton } from '@/ui';
import { ArtistDiscography } from './ArtistDiscography';
import { ArtistHero } from './ArtistHero';
import { LibraryTracks } from './LibraryTracks';
import { PopularTracks } from './PopularTracks';

const REFILL_MS = 4000;
const REFILL_TRIES = 3;

function useRefill(id: string, page: ArtistData | undefined, reload: () => void) {
    const tries = useRef({ id, count: 0 });
    const refill = useEffectEvent(reload);
    useEffect(() => {
        if (tries.current.id !== id) tries.current = { id, count: 0 };
        if (!page?.partial || tries.current.count >= REFILL_TRIES) return;
        const timer = window.setTimeout(() => {
            tries.current.count++;
            refill();
        }, REFILL_MS);
        return () => window.clearTimeout(timer);
    }, [id, page]);
}

function ArtistView({ page }: { page: ArtistData }) {
    const { artist } = page;

    useEffect(() => {
        useLibrary.getState().addRecent('artists', artist);
    }, [artist]);

    return (
        <>
            <title>{artist.name}</title>
            <ArtistHero page={page} />
            <PopularTracks artist={artist} tracks={filterTracks([...page.topTracks])} />
            <LibraryTracks artist={artist} />
            <ArtistDiscography page={page} />
        </>
    );
}

export default function ArtistPage() {
    const { t } = useTranslation();
    const { id = '' } = useParams<{ id: string }>();
    const { data, error, reload } = useQuery(`artist:${id}`, (signal) => getArtist(id, { signal }));
    useRefill(id, data, reload);
    if (data) return <ArtistView key={id} page={data} />;
    if (error) return <LoadError error={error} what={t('common.nouns.artist')} onRetry={reload} />;
    return <PageSkeleton round />;
}

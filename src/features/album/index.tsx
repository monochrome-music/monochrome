import { ShieldAlert } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useLocation, useParams } from 'wouter';
import { getAlbum } from '@/engine/api/catalog';
import { resolveLegacyAlbum } from '@/engine/api/entity-id';
import { isHardcodedBlockedAlbum, isHardcodedBlockedTrack } from '@/engine/storage/content-blocking';
import type { AlbumPage as AlbumData, Track } from '@/engine/types';
import { LoadError, useQuery } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { EmptyState, PageSkeleton } from '@/ui';
import { AlbumHero } from './AlbumHero';
import { AlbumShelves } from './AlbumShelves';
import { AlbumCredits, AlbumTracks } from './AlbumTracks';

const byPosition = (a: Track, b: Track) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber;

const isUnavailable = ({ album, tracks }: AlbumData) =>
    isHardcodedBlockedAlbum(album) || (tracks.length > 0 && tracks.every(isHardcodedBlockedTrack));

function AlbumView({ data }: { data: AlbumData }) {
    const { album } = data;
    const page = useMemo(() => ({ album, tracks: [...data.tracks].sort(byPosition) }), [album, data.tracks]);

    useEffect(() => {
        useLibrary.getState().addRecent('albums', album);
    }, [album]);

    if (isUnavailable(page))
        return (
            <EmptyState
                icon={<ShieldAlert />}
                title="Unavailable"
                description="This content is unavailable due to a DMCA notice."
            />
        );

    return (
        <>
            <title>{`${album.title} - ${album.artist.name}`}</title>
            <AlbumHero page={page} />
            <AlbumTracks page={page} />
            <AlbumCredits page={page} />
            <AlbumShelves album={album} />
        </>
    );
}

export default function AlbumPage() {
    const { id = '' } = useParams<{ id: string }>();
    const [, navigate] = useLocation();
    const { data, error, reload } = useQuery(`album:${id}`, async (signal) => {
        const real = await resolveLegacyAlbum(id);
        if (real && real !== id) navigate(`/album/${real}`, { replace: true });
        return getAlbum(real ?? id, { signal });
    });
    if (data) return <AlbumView key={id} data={data} />;
    if (error) return <LoadError error={error} what="Album" onRetry={reload} />;
    return <PageSkeleton />;
}

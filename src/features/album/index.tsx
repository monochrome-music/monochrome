import { ShieldAlert } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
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
    const { t } = useTranslation();
    const { album } = data;
    const page = useMemo(() => ({ album, tracks: [...data.tracks].sort(byPosition) }), [album, data.tracks]);

    useEffect(() => {
        useLibrary.getState().addRecent('albums', album);
    }, [album]);

    if (isUnavailable(page))
        return (
            <EmptyState
                icon={<ShieldAlert />}
                title={t('catalog.dmca.title')}
                description={t('catalog.dmca.description')}
            />
        );

    return (
        <>
            <title>{t('catalog.track.documentTitle', { title: album.title, artist: album.artist.name })}</title>
            <AlbumHero page={page} />
            <AlbumTracks page={page} />
            <AlbumCredits page={page} />
            <AlbumShelves album={album} />
        </>
    );
}

export default function AlbumPage() {
    const { t } = useTranslation();
    const { id = '' } = useParams<{ id: string }>();
    const [, navigate] = useLocation();
    const { data, error, reload } = useQuery(`album:${id}`, async (signal) => {
        const real = await resolveLegacyAlbum(id);
        if (real && real !== id) navigate(`/album/${real}`, { replace: true });
        return getAlbum(real ?? id, { signal });
    });
    if (data) return <AlbumView key={id} data={data} />;
    if (error) return <LoadError error={error} what={t('common.nouns.album')} onRetry={reload} />;
    return <PageSkeleton />;
}

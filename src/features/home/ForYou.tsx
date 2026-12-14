import { Radio, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { recommendedAlbums, recommendedTracks } from '@/engine/api/recommendations/recs';
import { similarArtists } from '@/engine/api/similar-artists';
import { refineRecommendations } from '@/engine/listening/smart';
import { filterAlbums, filterArtists, filterTracks } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import {
    CardShelf,
    ConnectedTrackList,
    renderAlbum,
    renderArtist,
    SectionError,
    useQuery,
    type QueryResult,
} from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';
import { Button, EmptyState, IconButton, Section, TrackListSkeleton } from '@/ui';
import { JumpBackIn } from './JumpBackIn';
import { homeSeeds, unfollowedArtists, unknownTracks, unownedAlbums } from './personalize';
import { loadUserLibrary } from './useUserLibrary';

function Refresh({ onClick }: { onClick: () => void }) {
    const { t } = useTranslation();
    return (
        <IconButton
            label={t('catalog.home.refresh')}
            icon={<RotateCw />}
            variant="secondary"
            size="sm"
            onClick={onClick}
        />
    );
}

const useRefreshable = () => {
    const [nonce, setNonce] = useState(0);
    return { nonce, refresh: () => setNonce(nonce + 1) };
};

function SongsBody({ songs, contextKey }: { songs: QueryResult<Track[]>; contextKey: string }) {
    const { t } = useTranslation();
    if (songs.data?.length)
        return (
            <ConnectedTrackList
                tracks={songs.data}
                context={{ key: contextKey }}
                showCover
                columns={2}
                label={t('catalog.home.recommendedSongs')}
            />
        );
    if (songs.data) return <EmptyState compact title={t('catalog.home.noSongs')} />;
    if (songs.error) return <SectionError error={songs.error} onRetry={songs.reload} />;
    return <TrackListSkeleton count={10} showAlbum />;
}

function RecommendedSongs() {
    const { t } = useTranslation();
    const { nonce, refresh } = useRefreshable();
    const songs = useQuery(`home-songs:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const tracks = await recommendedTracks(homeSeeds(library), { limit: 20, skipCache: nonce > 0 });
        return filterTracks(refineRecommendations(unknownTracks(tracks, library)));
    });
    return (
        <Section
            title={t('catalog.home.recommendedSongs')}
            actions={
                <>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<Radio />}
                        onClick={() => void usePlayer.getState().enableRadio()}
                    >
                        {t('catalog.home.infiniteRadio')}
                    </Button>
                    <Refresh onClick={refresh} />
                </>
            }
        >
            <SongsBody songs={songs} contextKey={`home-songs:${nonce}`} />
        </Section>
    );
}

function RecommendedAlbums() {
    const { t } = useTranslation();
    const { nonce, refresh } = useRefreshable();
    const albums = useQuery(`home-albums:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const found = await recommendedAlbums(homeSeeds(library), { limit: 16 });
        return filterAlbums(unownedAlbums(found, library)).slice(0, 12);
    });
    return (
        <CardShelf
            title={t('catalog.home.recommendedAlbums')}
            query={albums}
            render={renderAlbum}
            actions={<Refresh onClick={refresh} />}
            empty={t('catalog.home.albumsEmpty')}
            failed={t('catalog.home.albumsFailed')}
        />
    );
}

function RecommendedArtists() {
    const { t } = useTranslation();
    const { nonce, refresh } = useRefreshable();
    const artists = useQuery(`home-artists:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const seed = homeSeeds(library).find((track) => track.artist.name);
        if (!seed) return [];
        return filterArtists(unfollowedArtists(await similarArtists([seed.artist.name]), library)).slice(0, 12);
    });
    return (
        <CardShelf
            title={t('catalog.home.recommendedArtists')}
            query={artists}
            render={renderArtist}
            round
            actions={<Refresh onClick={refresh} />}
            empty={t('catalog.home.artistsEmpty')}
            failed={t('catalog.home.artistsFailed')}
        />
    );
}

export function ForYou() {
    const showSongs = useSetting('homeRecommendedSongs');
    const showAlbums = useSetting('homeRecommendedAlbums');
    const showArtists = useSetting('homeRecommendedArtists');
    const showRecent = useSetting('homeJumpBackIn');
    return (
        <>
            {showSongs && <RecommendedSongs />}
            {showAlbums && <RecommendedAlbums />}
            {showArtists && <RecommendedArtists />}
            {showRecent && <JumpBackIn />}
        </>
    );
}

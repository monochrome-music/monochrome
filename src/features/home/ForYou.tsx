import { Radio, RotateCw } from 'lucide-react';
import { useState } from 'react';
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

const Refresh = ({ onClick }: { onClick: () => void }) => (
    <IconButton label="Refresh" icon={<RotateCw />} variant="secondary" size="sm" onClick={onClick} />
);

const useRefreshable = () => {
    const [nonce, setNonce] = useState(0);
    return { nonce, refresh: () => setNonce(nonce + 1) };
};

function SongsBody({ songs, contextKey }: { songs: QueryResult<Track[]>; contextKey: string }) {
    if (songs.data?.length)
        return (
            <ConnectedTrackList
                tracks={songs.data}
                context={{ key: contextKey }}
                showCover
                columns={2}
                label="Recommended Songs"
            />
        );
    if (songs.data) return <EmptyState compact title="No song recommendations found." />;
    if (songs.error) return <SectionError error={songs.error} onRetry={songs.reload} />;
    return <TrackListSkeleton count={10} showAlbum />;
}

function RecommendedSongs() {
    const { nonce, refresh } = useRefreshable();
    const songs = useQuery(`home-songs:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const tracks = await recommendedTracks(homeSeeds(library), { limit: 20, skipCache: nonce > 0 });
        return filterTracks(refineRecommendations(unknownTracks(tracks, library)));
    });
    return (
        <Section
            title="Recommended Songs"
            actions={
                <>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<Radio />}
                        onClick={() => void usePlayer.getState().enableRadio()}
                    >
                        Infinite Radio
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
    const { nonce, refresh } = useRefreshable();
    const albums = useQuery(`home-albums:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const found = await recommendedAlbums(homeSeeds(library), { limit: 16 });
        return filterAlbums(unownedAlbums(found, library)).slice(0, 12);
    });
    return (
        <CardShelf
            title="Recommended Albums"
            query={albums}
            render={renderAlbum}
            actions={<Refresh onClick={refresh} />}
            empty="Tell us more about what you like so we can recommend albums!"
            failed="Failed to load album recommendations."
        />
    );
}

function RecommendedArtists() {
    const { nonce, refresh } = useRefreshable();
    const artists = useQuery(`home-artists:${nonce}`, async () => {
        const library = await loadUserLibrary();
        const seed = homeSeeds(library).find((track) => track.artist.name);
        if (!seed) return [];
        return filterArtists(unfollowedArtists(await similarArtists([seed.artist.name]), library)).slice(0, 12);
    });
    return (
        <CardShelf
            title="Recommended Artists"
            query={artists}
            render={renderArtist}
            round
            actions={<Refresh onClick={refresh} />}
            empty="Listen to more music to get artist recommendations."
            failed="Failed to load artist recommendations."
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

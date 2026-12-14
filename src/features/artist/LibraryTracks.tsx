import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Artist, Track } from '@/engine/types';
import { ConnectedTrackList } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Button, Section } from '@/ui';
import { usePlaylistTracks } from './usePlaylistTracks';

const byArtist = (artistId: string) => (track: Track) =>
    track.artist.id === artistId || track.artists.some((artist) => artist.id === artistId);

export function LibraryTracks({ artist }: { artist: Artist }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(true);
    const liked = useLibrary((state) => state.favorites.track);
    const playlistTracks = usePlaylistTracks();

    const tracks = useMemo(() => {
        const matches = byArtist(artist.id);
        const seen = new Set<string>();
        return [...liked, ...(playlistTracks.data ?? [])]
            .filter(matches)
            .filter((track) => !seen.has(track.id) && !!seen.add(track.id));
    }, [artist.id, liked, playlistTracks.data]);

    if (!tracks.length) return null;

    return (
        <Section
            title={t('catalog.artist.inLibrary', { count: tracks.length })}
            actions={
                <Button
                    variant="ghost"
                    size="sm"
                    iconEnd={open ? <ChevronUp /> : <ChevronDown />}
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    {open ? t('catalog.artist.hide') : t('catalog.artist.show')}
                </Button>
            }
        >
            {open && (
                <ConnectedTrackList
                    tracks={tracks}
                    context={{ key: `artist:${artist.id}:library`, artistId: artist.id }}
                    showCover
                    showAlbum
                    label={t('catalog.artist.yourTracks', { name: artist.name })}
                />
            )}
        </Section>
    );
}

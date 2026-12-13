import { useState } from 'react';
import type { Artist, Track } from '@/engine/types';
import { ConnectedTrackList } from '@/features/shared';
import { Button, Section } from '@/ui';

const PREVIEW_COUNT = 10;

export function PopularTracks({ artist, tracks }: { artist: Artist; tracks: readonly Track[] }) {
    const [expanded, setExpanded] = useState(false);
    if (!tracks.length) return null;
    const visible = expanded ? tracks : tracks.slice(0, PREVIEW_COUNT);

    return (
        <Section
            title="Popular Tracks"
            actions={
                tracks.length > PREVIEW_COUNT && (
                    <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>
                        {expanded ? 'Show less' : 'Show more'}
                    </Button>
                )
            }
        >
            <ConnectedTrackList
                tracks={visible}
                context={{ key: `artist:${artist.id}:top`, artistId: artist.id }}
                showCover
                columns={2}
                label={`Popular tracks by ${artist.name}`}
            />
        </Section>
    );
}

import { useState } from 'react';
import { matchTrackerArtist } from '@/engine/api/unreleased';
import type { TrackerArtist } from '@/engine/tracker-types';
import { EraCard } from '@/features/unreleased/EraCard';
import { useTrackerArtists, useTrackerProject } from '@/features/unreleased/tracker';
import { Button, MediaGrid, Section } from '@/ui';
import styles from './Artist.module.css';

function UnreleasedProjects({ artist }: { artist: TrackerArtist }) {
    const { data, error, loading, reload } = useTrackerProject(artist.sheetId);
    const eras = data?.eras.filter((era) => era.tracks.length > 0) ?? [];

    if (eras.length && data)
        return (
            <Section title="Unreleased Music">
                <MediaGrid>
                    {eras.map((era) => (
                        <EraCard key={era.name} sheetId={artist.sheetId} era={era} fallbackCover={data.artist.image} />
                    ))}
                </MediaGrid>
            </Section>
        );

    const label = loading ? 'Loading...' : error ? 'Failed to load' : 'No unreleased projects';
    return (
        <div className={styles.loadUnreleased}>
            <Button variant="primary" disabled={!error} onClick={reload}>
                {label}
            </Button>
        </div>
    );
}

export function ArtistUnreleased({ name }: { name: string }) {
    const artists = useTrackerArtists();
    const [open, setOpen] = useState(false);
    const match = artists.data ? matchTrackerArtist(artists.data, name) : null;
    if (!match) return null;
    if (open) return <UnreleasedProjects artist={match} />;
    return (
        <div className={styles.loadUnreleased}>
            <Button variant="primary" onClick={() => setOpen(true)}>
                Load Unreleased Projects
            </Button>
        </div>
    );
}

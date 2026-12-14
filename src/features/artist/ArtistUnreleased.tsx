import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { matchTrackerArtist } from '@/engine/api/unreleased';
import type { TrackerArtist } from '@/engine/tracker-types';
import { EraCard } from '@/features/unreleased/EraCard';
import { useTrackerArtists, useTrackerProject } from '@/features/unreleased/tracker';
import { Button, MediaGrid, Section } from '@/ui';
import styles from './Artist.module.css';

function UnreleasedProjects({ artist }: { artist: TrackerArtist }) {
    const { t } = useTranslation();
    const { data, error, loading, reload } = useTrackerProject(artist.sheetId);
    const eras = data?.eras.filter((era) => era.tracks.length > 0) ?? [];

    if (eras.length && data)
        return (
            <Section title={t('catalog.unreleased.title')}>
                <MediaGrid>
                    {eras.map((era) => (
                        <EraCard key={era.name} sheetId={artist.sheetId} era={era} fallbackCover={data.artist.image} />
                    ))}
                </MediaGrid>
            </Section>
        );

    const label = loading
        ? t('catalog.artist.unreleased.loading')
        : error
          ? t('catalog.artist.unreleased.failed')
          : t('catalog.artist.unreleased.none');
    return (
        <div className={styles.loadUnreleased}>
            <Button variant="primary" disabled={!error} onClick={reload}>
                {label}
            </Button>
        </div>
    );
}

export function ArtistUnreleased({ name }: { name: string }) {
    const { t } = useTranslation();
    const artists = useTrackerArtists();
    const [open, setOpen] = useState(false);
    const match = artists.data ? matchTrackerArtist(artists.data, name) : null;
    if (!match) return null;
    if (open) return <UnreleasedProjects artist={match} />;
    return (
        <div className={styles.loadUnreleased}>
            <Button variant="primary" onClick={() => setOpen(true)}>
                {t('catalog.artist.unreleased.load')}
            </Button>
        </div>
    );
}

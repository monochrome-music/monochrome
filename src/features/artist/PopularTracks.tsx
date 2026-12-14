import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Artist, Track } from '@/engine/types';
import { ConnectedTrackList } from '@/features/shared';
import { Button, Section } from '@/ui';

const PREVIEW_COUNT = 10;

export function PopularTracks({ artist, tracks }: { artist: Artist; tracks: readonly Track[] }) {
    const { t } = useTranslation();
    const [expanded, setExpanded] = useState(false);
    if (!tracks.length) return null;
    const visible = expanded ? tracks : tracks.slice(0, PREVIEW_COUNT);

    return (
        <Section
            title={t('catalog.artist.popular')}
            actions={
                tracks.length > PREVIEW_COUNT && (
                    <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>
                        {expanded ? t('common.actions.showLess') : t('common.actions.showMore')}
                    </Button>
                )
            }
        >
            <ConnectedTrackList
                tracks={visible}
                context={{ key: `artist:${artist.id}:top`, artistId: artist.id }}
                showCover
                columns={2}
                label={t('catalog.artist.popularBy', { name: artist.name })}
            />
        </Section>
    );
}

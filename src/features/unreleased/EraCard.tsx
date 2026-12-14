import { useTranslation } from 'react-i18next';
import type { TrackerEra, TrackerProject } from '@/engine/tracker-types';
import { unreleasedPath, usePlayCollection } from '@/features/shared';
import { MediaCard, MediaGrid, Section } from '@/ui';
import { availableTracks, eraSource, eraSubtitle } from './tracker';

interface EraCardProps {
    sheetId: string;
    era: TrackerEra;
    fallbackCover: string;
}

export function EraCard({ sheetId, era, fallbackCover }: EraCardProps) {
    const collection = usePlayCollection(eraSource(sheetId, era), () => availableTracks(era.tracks));
    return (
        <MediaCard
            title={era.name}
            subtitle={eraSubtitle(era)}
            cover={era.cover ?? fallbackCover}
            href={unreleasedPath(sheetId, era.name)}
            onPlay={collection.toggle}
            isPlaying={collection.playing}
        />
    );
}

interface OtherErasProps {
    sheetId: string;
    project: TrackerProject;
    current: string;
}

export function OtherEras({ sheetId, project, current }: OtherErasProps) {
    const { t } = useTranslation();
    const others = project.eras.filter((item) => item.name !== current && item.tracks.length > 0);
    if (!others.length) return null;
    return (
        <Section title={t('catalog.unreleased.moreFrom', { name: project.artist.name })}>
            <MediaGrid>
                {others.map((item) => (
                    <EraCard key={item.name} sheetId={sheetId} era={item} fallbackCover={project.artist.image} />
                ))}
            </MediaGrid>
        </Section>
    );
}

import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getEditorsPicks, resolveEditorsPick } from '@/engine/api/editors-picks';
import type { Album } from '@/engine/types';
import { AlbumCard, SectionError, useQuery } from '@/features/shared';
import { runPool } from '@/lib/async';
import { CardGridSkeleton, EmptyState, MediaGrid } from '@/ui';

const loadPicks = async (signal: AbortSignal): Promise<Album[]> => {
    const picks = await getEditorsPicks({ signal });
    const resolved = await runPool(picks, 4, (pick) => resolveEditorsPick(pick, { signal }).catch(() => null));
    const seen = new Set<string>();
    return resolved.filter((album): album is Album => !!album && !seen.has(album.id) && !!seen.add(album.id));
};

export function EditorsPicks() {
    const { t } = useTranslation();
    const { data, error, reload } = useQuery('home-editors-picks', loadPicks);
    if (error) return <SectionError error={error} onRetry={reload} />;
    if (!data) return <CardGridSkeleton count={12} />;
    if (!data.length) return <EmptyState compact icon={<Sparkles />} title={t('catalog.home.noEditorsPicks')} />;
    return (
        <MediaGrid>
            {data.map((album) => (
                <AlbumCard key={album.id} album={album} />
            ))}
        </MediaGrid>
    );
}

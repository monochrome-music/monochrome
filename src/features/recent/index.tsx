import { History, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConnectedTrackList } from '@/features/shared';
import { i18n } from '@/i18n';
import { formatTime } from '@/i18n/format';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, confirm, EmptyState, PageHeader, Section, toast, TrackListSkeleton } from '@/ui';
import { groupByDay, type DayGroup } from './groupByDay';
import styles from './Recent.module.css';

const playedTime = (timestamp: number | undefined) =>
    timestamp && (
        <time className={styles.played} dateTime={new Date(timestamp).toISOString()}>
            {formatTime(timestamp)}
        </time>
    );

const clear = async () => {
    const confirmed = await confirm({
        title: i18n.t('library.recent.clearConfirm.title'),
        description: i18n.t('library.recent.clearConfirm.description'),
        confirmLabel: i18n.t('library.recent.clearConfirm.confirm'),
        danger: true,
    });
    if (!confirmed) return;
    try {
        await useLibrary.getState().clearHistory();
        toast(i18n.t('library.recent.cleared'));
    } catch (error) {
        toast.error(i18n.t('library.recent.clearFailed'), { description: errorMessage(error) });
    }
};

function RecentBody({ loaded, groups }: { loaded: boolean; groups: DayGroup[] }) {
    const { t } = useTranslation();
    if (!loaded) return <TrackListSkeleton showAlbum />;
    if (!groups.length)
        return (
            <EmptyState
                icon={<History />}
                title={t('common.state.empty')}
                description={t('library.recent.empty')}
            />
        );
    return groups.map((group) => (
        <Section key={group.key} title={group.label} variant="label">
            <ConnectedTrackList
                tracks={group.tracks}
                context={{ key: `recent:${group.key}` }}
                showCover
                aside={(index) => playedTime(group.playedAt[index])}
                label={group.label}
            />
        </Section>
    ));
}

export default function RecentPage() {
    const { t } = useTranslation();
    const loaded = useLibrary((state) => state.loaded);
    const history = useLibrary((state) => state.history);
    const groups = groupByDay(history);

    return (
        <>
            <PageHeader
                title={t('library.recent.title')}
                aside={
                    history.length > 0 && (
                        <Button pill icon={<Trash2 />} onClick={() => void clear()}>
                            {t('library.recent.clear')}
                        </Button>
                    )
                }
            />
            <RecentBody loaded={loaded} groups={groups} />
        </>
    );
}

import { History, Trash2 } from 'lucide-react';
import { ConnectedTrackList } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, confirm, EmptyState, PageHeader, Section, toast, TrackListSkeleton } from '@/ui';
import { groupByDay, type DayGroup } from './groupByDay';
import styles from './Recent.module.css';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const playedTime = (timestamp: number | undefined) =>
    timestamp && (
        <time className={styles.played} dateTime={new Date(timestamp).toISOString()}>
            {timeFormat.format(timestamp)}
        </time>
    );

const clear = async () => {
    const confirmed = await confirm({
        title: 'Clear listening history?',
        description: 'Clear all recently played tracks? This cannot be undone.',
        confirmLabel: 'Clear',
        danger: true,
    });
    if (!confirmed) return;
    try {
        await useLibrary.getState().clearHistory();
        toast('History cleared');
    } catch (error) {
        toast.error('Could not clear history', { description: errorMessage(error) });
    }
};

function RecentBody({ loaded, groups }: { loaded: boolean; groups: DayGroup[] }) {
    if (!loaded) return <TrackListSkeleton showAlbum />;
    if (!groups.length)
        return (
            <EmptyState icon={<History />} title="Nothing here yet" description="You haven't played any tracks yet." />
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
    const loaded = useLibrary((state) => state.loaded);
    const history = useLibrary((state) => state.history);
    const groups = groupByDay(history);

    return (
        <>
            <PageHeader
                title="Recently played"
                aside={
                    history.length > 0 && (
                        <Button pill icon={<Trash2 />} onClick={() => void clear()}>
                            Clear history
                        </Button>
                    )
                }
            />
            <RecentBody loaded={loaded} groups={groups} />
        </>
    );
}

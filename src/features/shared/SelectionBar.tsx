import { CheckCheck, Download, Heart, ListEnd, ListPlus, Play, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/ui';
import { addToQueue, downloadTracks, likeTracks } from './actions';
import { openAddToPlaylist } from './modals';
import { playTracksFrom } from './playSource';
import { allSelected, clearSelection, selectAll, selectedTracksOf, useSelection } from './selection';
import styles from './SelectionBar.module.css';
import { useTrackClipboard } from './useTrackClipboard';

export function SelectionBar() {
    useTrackClipboard();
    const { t } = useTranslation();
    const tracks = useSelection(useShallow((state) => selectedTracksOf(state.tracks, state.selected)));
    const complete = useSelection(allSelected);
    if (!tracks.length) return null;

    return (
        <div role="toolbar" aria-label={t('shared.selection.label')} className={styles.bar}>
            <span className={styles.count} aria-live="polite">
                {t('shared.selection.count', { count: tracks.length })}
            </span>
            <div className={styles.actions}>
                <Button size="sm" pill icon={<Play />} onClick={() => void playTracksFrom(tracks)}>
                    {t('common.actions.play')}
                </Button>
                <Button size="sm" pill icon={<ListEnd />} onClick={() => void addToQueue(tracks)}>
                    {t('common.actions.addToQueue')}
                </Button>
                <Button size="sm" pill icon={<ListPlus />} onClick={() => openAddToPlaylist(tracks)}>
                    {t('common.actions.addToPlaylist')}
                </Button>
                <Button size="sm" pill icon={<Download />} onClick={() => void downloadTracks(tracks)}>
                    {t('common.actions.download')}
                </Button>
                <Button size="sm" pill icon={<Heart />} onClick={() => void likeTracks(tracks)}>
                    {t('common.actions.like')}
                </Button>
            </div>
            {!complete && (
                <Button size="sm" pill variant="ghost" icon={<CheckCheck />} onClick={selectAll}>
                    {t('shared.selection.all')}
                </Button>
            )}
            <Button size="sm" pill variant="ghost" icon={<X />} onClick={clearSelection}>
                {t('shared.selection.clear')}
            </Button>
        </div>
    );
}

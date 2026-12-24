import clsx from 'clsx';
import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '@/stores/library';
import styles from './SharedMark.module.css';

export function SharedMark({ playlistId, className }: { playlistId: string; className?: string }) {
    const { t } = useTranslation();
    const shared = useLibrary((state) => state.playlists.some((item) => item.id === playlistId && !!item.shared));
    if (!shared) return null;
    return <Users role="img" aria-label={t('shared.collaborate.mark')} className={clsx(styles.mark, className)} />;
}

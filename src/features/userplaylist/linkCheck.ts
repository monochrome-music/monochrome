import { create } from 'zustand';
import { autoCheckLink, checkLink } from '@/engine/import';
import { unlinkPlaylist } from '@/engine/storage/playlists';
import type { Id, UserPlaylist } from '@/engine/types';
import { reportImport } from '@/features/shared/playlistImport/missingStore';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error';
import { toast } from '@/ui';

export const useLinkCheck = create<{ checking: Id | null }>()(() => ({ checking: null }));

const announce = (added: number) =>
    toast.success(i18n.t('library.userPlaylist.link.added', { added: formatNumber(added) }));

export const checkOnOpen = async (id: Id): Promise<void> => {
    if (!navigator.onLine) return;
    try {
        const { added } = await autoCheckLink(id);
        if (added) announce(added);
    } catch (error) {
        console.warn('Playlist link check failed', error);
    }
};

export const checkNow = async ({ id, name }: UserPlaylist): Promise<void> => {
    if (useLinkCheck.getState().checking) return;
    useLinkCheck.setState({ checking: id });
    try {
        const { added, missing, failed } = await checkLink(id);
        if (added) announce(added);
        else if (!missing.length) toast(i18n.t('library.userPlaylist.link.upToDate'));
        reportImport(name, { tracks: [], missing, failed, librarySummary: null });
    } catch (error) {
        toast.error(i18n.t('library.userPlaylist.link.failed'), { description: errorMessage(error) });
    } finally {
        useLinkCheck.setState({ checking: null });
    }
};

export const stopChecking = async ({ id }: UserPlaylist): Promise<void> => {
    try {
        await unlinkPlaylist(id);
        toast.success(i18n.t('library.userPlaylist.link.stopped'));
    } catch (error) {
        toast.error(i18n.t('library.userPlaylist.updateFailed'), { description: errorMessage(error) });
    }
};

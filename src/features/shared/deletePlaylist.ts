import type { UserPlaylist } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { confirm, toast } from '@/ui';

const wording = ({ name, shared }: UserPlaylist) => {
    if (shared && !shared.owner)
        return {
            title: i18n.t('shared.collaborate.leaveConfirm.title', { name }),
            description: i18n.t('shared.collaborate.leaveConfirm.description'),
            confirmLabel: i18n.t('shared.collaborate.leave'),
            done: i18n.t('shared.collaborate.left', { name }),
        };
    return {
        title: i18n.t('shared.menu.deleteConfirm.title', { name }),
        description: shared
            ? i18n.t('shared.collaborate.deleteDescription')
            : i18n.t('shared.menu.deleteConfirm.description'),
        confirmLabel: i18n.t('common.actions.delete'),
        done: i18n.t('shared.menu.deleted', { name }),
    };
};

export const deleteUserPlaylist = async (playlist: UserPlaylist): Promise<boolean> => {
    const { done, ...question } = wording(playlist);
    if (!(await confirm({ ...question, danger: true }))) return false;
    try {
        await useLibrary.getState().deletePlaylist(playlist.id);
    } catch (error) {
        toast.error(i18n.t('shared.collaborate.deleteFailed'), { description: errorMessage(error) });
        return false;
    }
    toast(done);
    return true;
};

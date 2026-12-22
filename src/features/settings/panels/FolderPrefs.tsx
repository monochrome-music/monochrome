import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { canPickFolder, chooseDownloadsFolder } from '@/engine/downloads/destination';
import { chooseLocalFolder } from '@/engine/local/library';
import { localFilesSupport } from '@/engine/local/support';
import { i18n } from '@/i18n';
import { isAbortError } from '@/lib/async';
import { errorMessage } from '@/lib/error';
import { useDownloads } from '@/stores/downloads';
import { loadFolders, useFolders } from '@/stores/folders';
import { Button, toast } from '@/ui';
import { SettingRow } from '../rows/SettingRow';

interface FolderRowProps {
    label: string;
    status: string;
    chosen: boolean;
    choose: (() => Promise<void>) | null;
}

const report = (error: unknown) => {
    if (isAbortError(error)) return;
    toast.error(i18n.t('library.local.accessFailed'), { description: errorMessage(error) });
};

function FolderRow({ label, status, chosen, choose }: FolderRowProps) {
    const { t } = useTranslation();
    useEffect(() => void loadFolders(), []);
    const action = chosen ? t('library.local.changeFolder') : t('settings.downloads.folders.choose');
    return (
        <SettingRow label={label} description={status}>
            {choose && (
                <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`${label}: ${action}`}
                    onClick={() => void choose().catch(report)}
                >
                    {action}
                </Button>
            )}
        </SettingRow>
    );
}

export function DownloadsFolderRow() {
    const { t } = useTranslation();
    const { bulkDownloadMethod, rememberBulkDownloadFolder, downloadSinglesToFolder } = useDownloads(
        (state) => state.settings
    );
    const saved = useFolders((state) => state.bulk_download_folder_handle);
    const media = useFolders((state) => state.local_folder_handle);
    const supported = canPickFolder();
    const own = rememberBulkDownloadFolder && (bulkDownloadMethod === 'folder' || downloadSinglesToFolder) && saved;

    const status = () => {
        if (!supported) return t('settings.downloads.folders.downloads.unsupported');
        if (bulkDownloadMethod === 'local')
            return media
                ? t('settings.downloads.folders.downloads.sameAsMedia', { folder: media })
                : t('settings.downloads.folders.downloads.asks');
        if (own) return t('settings.downloads.folders.current', { folder: own });
        return bulkDownloadMethod === 'folder'
            ? t('settings.downloads.folders.downloads.asks')
            : t('settings.downloads.folders.downloads.browser');
    };

    return (
        <FolderRow
            label={t('settings.downloads.folders.downloads.label')}
            status={status()}
            chosen={bulkDownloadMethod !== 'local' && !!own}
            choose={supported ? chooseDownloadsFolder : null}
        />
    );
}

export function MediaFolderRow() {
    const { t } = useTranslation();
    const folder = useFolders((state) => state.local_folder_handle);
    const { supported } = localFilesSupport();

    const status = () => {
        if (!supported) return t('settings.downloads.folders.media.unsupported');
        return folder
            ? t('settings.downloads.folders.current', { folder })
            : t('settings.downloads.folders.media.none');
    };

    return (
        <FolderRow
            label={t('settings.downloads.folders.media.label')}
            status={status()}
            chosen={!!folder}
            choose={supported ? chooseLocalFolder : null}
        />
    );
}

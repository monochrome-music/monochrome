import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import { i18n } from '@/i18n';
import { exportLibrary, importLibrary } from '@/engine/storage/backup';
import { applySettings, exportSettings } from '@/engine/storage/settings-backup';
import { clearEntityCache } from '@/engine/api/entities';
import { clearSearchCache } from '@/engine/api/search';
import { parseJson } from '@/lib/json';
import { Button, toast } from '@/ui';
import { downloadFile, pickTextFile, today } from '../files';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

const LIBRARY_KEYS = [
    'favorites_tracks',
    'favorites_albums',
    'favorites_artists',
    'favorites_playlists',
    'favorites_mixes',
    'history_tracks',
    'user_playlists',
    'user_folders',
];

const isLibraryBackup = (data: Record<string, unknown>) => LIBRARY_KEYS.some((key) => key in data);

const importLibraryData = async (data: Record<string, unknown>) => {
    const changed = await importLibrary(data);
    if (changed) toast.success(i18n.t('settings.system.libraryBackup.imported'));
    else toast(i18n.t('settings.system.libraryBackup.nothingNew'));
};

const readJson = async (): Promise<unknown> => {
    const text = await pickTextFile('application/json,.json');
    return text === null ? null : parseJson(text);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const exportLibraryFile = async () => {
    const data = await exportLibrary();
    const name = `monochrome-library-${today()}.json`;
    downloadFile(name, JSON.stringify(data, null, 2), 'application/json');
    toast.success(i18n.t('settings.system.exported', { name }));
};

const importLibraryFile = async () => {
    try {
        const data = await readJson();
        if (data === null) return;
        if (!isRecord(data)) throw new Error(i18n.t('settings.system.libraryBackup.invalid'));
        if (!isLibraryBackup(data) && applySettings(data)) {
            window.location.reload();
            return;
        }
        await importLibraryData(data);
    } catch (error) {
        toast.error(error instanceof Error ? error.message : i18n.t('settings.system.importFailed'));
    }
};

const exportSettingsFile = () => {
    const name = `monochrome-settings-${today()}.json`;
    downloadFile(name, JSON.stringify(exportSettings(), null, 2), 'application/json');
    toast.success(i18n.t('settings.system.exported', { name }));
};

const importSettingsFile = async () => {
    try {
        const data = await readJson();
        if (data === null) return;
        if (!isRecord(data)) throw new Error(i18n.t('settings.system.settingsBackup.invalid'));
        if (isLibraryBackup(data)) {
            await importLibraryData(data);
            return;
        }
        if (!applySettings(data)) throw new Error(i18n.t('settings.system.settingsBackup.invalid'));
        window.location.reload();
    } catch (error) {
        toast.error(error instanceof Error ? error.message : i18n.t('settings.system.importFailed'));
    }
};

interface BackupRowProps {
    labelKey: MessageKey;
    descriptionKey: MessageKey;
    onExport: () => unknown;
    onImport: () => unknown;
}

function BackupRow({ labelKey, descriptionKey, onExport, onImport }: BackupRowProps) {
    const { t } = useTranslation();
    return (
        <SettingRow label={t(labelKey)} description={t(descriptionKey)}>
            <div className={styles.row}>
                <Button variant="secondary" size="sm" onClick={() => void onExport()}>
                    {t('common.actions.export')}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void onImport()}>
                    {t('common.actions.import')}
                </Button>
            </div>
        </SettingRow>
    );
}

export const LibraryBackupRow = () => (
    <BackupRow
        labelKey="settings.system.libraryBackup.label"
        descriptionKey="settings.system.libraryBackup.description"
        onExport={exportLibraryFile}
        onImport={importLibraryFile}
    />
);

export const SettingsBackupRow = () => (
    <BackupRow
        labelKey="settings.system.settingsBackup.label"
        descriptionKey="settings.system.settingsBackup.description"
        onExport={exportSettingsFile}
        onImport={importSettingsFile}
    />
);

export function ClearCacheRow() {
    const { t } = useTranslation();
    return (
        <SettingRow label={t('settings.system.cache.label')} description={t('settings.system.cache.description')}>
            <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                    clearEntityCache();
                    clearSearchCache();
                    toast.success(t('settings.system.cache.cleared'));
                }}
            >
                {t('settings.system.cache.clear')}
            </Button>
        </SettingRow>
    );
}

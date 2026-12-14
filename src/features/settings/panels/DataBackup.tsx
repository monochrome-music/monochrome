import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import { i18n } from '@/i18n';
import { exportLibrary, importLibrary } from '@/engine/storage/backup';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { clearEntityCache } from '@/engine/api/entities';
import { clearSearchCache } from '@/engine/api/search';
import { Button, toast } from '@/ui';
import { downloadFile, pickTextFile, today } from '../files';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

const SETTING_KEYS = new Set(Object.values(SETTINGS).map((def) => def.key));
const isSettingKey = (key: string) => SETTING_KEYS.has(key) || key.startsWith('monochrome-');

const readJson = async (): Promise<unknown> => {
    const text = await pickTextFile('application/json,.json');
    return text === null ? null : JSON.parse(text);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const exportLibraryFile = async () => {
    const data = await exportLibrary();
    downloadFile(`monochrome-library-${today()}.json`, JSON.stringify(data, null, 2), 'application/json');
};

const importLibraryFile = async () => {
    try {
        const data = await readJson();
        if (data === null) return;
        if (!isRecord(data)) throw new Error(i18n.t('settings.system.libraryBackup.invalid'));
        const changed = await importLibrary(data);
        if (changed) toast.success(i18n.t('settings.system.libraryBackup.imported'));
        else toast(i18n.t('settings.system.libraryBackup.nothingNew'));
    } catch (error) {
        toast.error(error instanceof Error ? error.message : i18n.t('settings.system.importFailed'));
    }
};

const exportSettingsFile = () => {
    const entries = Object.keys(localStorage)
        .filter(isSettingKey)
        .map((key) => [key, localStorage.getItem(key)] as const);
    downloadFile(
        `monochrome-settings-${today()}.json`,
        JSON.stringify(Object.fromEntries(entries), null, 2),
        'application/json'
    );
};

const importSettingsFile = async () => {
    try {
        const data = await readJson();
        if (data === null) return;
        if (!isRecord(data)) throw new Error(i18n.t('settings.system.settingsBackup.invalid'));
        for (const [key, value] of Object.entries(data)) {
            if (isSettingKey(key)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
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

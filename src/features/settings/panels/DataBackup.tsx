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
        if (!isRecord(data)) throw new Error('Not a library backup');
        const changed = await importLibrary(data);
        if (changed) toast.success('Library imported');
        else toast('Nothing new to import');
    } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Import failed');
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
        if (!isRecord(data)) throw new Error('Not a settings backup');
        for (const [key, value] of Object.entries(data)) {
            if (isSettingKey(key)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
        window.location.reload();
    } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Import failed');
    }
};

interface BackupRowProps {
    label: string;
    description: string;
    onExport: () => unknown;
    onImport: () => unknown;
}

function BackupRow({ label, description, onExport, onImport }: BackupRowProps) {
    return (
        <SettingRow label={label} description={description}>
            <div className={styles.row}>
                <Button variant="secondary" size="sm" onClick={() => void onExport()}>
                    Export
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void onImport()}>
                    Import
                </Button>
            </div>
        </SettingRow>
    );
}

export const LibraryBackupRow = () => (
    <BackupRow
        label="Library Backup"
        description="Export or import your library and history as JSON"
        onExport={exportLibraryFile}
        onImport={importLibraryFile}
    />
);

export const SettingsBackupRow = () => (
    <BackupRow
        label="Settings Backup"
        description="Export or import all app settings as JSON"
        onExport={exportSettingsFile}
        onImport={importSettingsFile}
    />
);

export function ClearCacheRow() {
    return (
        <SettingRow label="Cache" description="Stores API responses to reduce requests">
            <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                    clearEntityCache();
                    clearSearchCache();
                    toast.success('Cache cleared');
                }}
            >
                Clear Cache
            </Button>
        </SettingRow>
    );
}

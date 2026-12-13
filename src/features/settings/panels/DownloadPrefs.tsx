import { useState } from 'react';
import type { BulkDownloadMethod, DownloadSettings } from '@/engine/downloads/settings';
import { DEFAULT_FILENAME_TEMPLATE, DEFAULT_FOLDER_TEMPLATE, saveFolderHandle } from '@/engine/downloads/settings';
import { useDownloads } from '@/stores/downloads';
import { Button, Input, Select, toast } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { SwitchRow } from '../rows/SwitchRow';
import rows from '../rows/Rows.module.css';

type BoolKey = {
    [K in keyof DownloadSettings]: DownloadSettings[K] extends boolean ? K : never;
}[keyof DownloadSettings];
type TemplateKey = 'folderTemplate' | 'filenameTemplate';

const useDownloadSetting = <K extends keyof DownloadSettings>(key: K) => {
    const value = useDownloads((state) => state.settings[key]);
    const update = useDownloads((state) => state.updateSettings);
    return [value, (next: DownloadSettings[K]) => void update({ [key]: next })] as const;
};

const usesFolder = (method: BulkDownloadMethod) => method === 'folder' || method === 'local';

const METHODS: { value: BulkDownloadMethod; label: string }[] = [
    { value: 'zip', label: 'ZIP Archive' },
    { value: 'folder', label: 'Folder Picker' },
    { value: 'local', label: 'Local Media Folder' },
    { value: 'individual', label: 'Individual Files' },
];

function DownloadToggle({ setting, label, description }: { setting: BoolKey; label: string; description: string }) {
    const [value, setValue] = useDownloadSetting(setting);
    return <SwitchRow label={label} description={description} checked={value} onCheckedChange={setValue} />;
}

function TemplateRow({
    setting,
    label,
    tokens,
    fallback,
}: {
    setting: TemplateKey;
    label: string;
    tokens: string;
    fallback: string;
}) {
    const [saved, save] = useDownloadSetting(setting);
    const [draft, setDraft] = useState<string | null>(null);
    return (
        <SettingRow label={label} description={`Tokens: ${tokens}`} wide>
            <Input
                aria-label={label}
                wrapperClassName={rows.textInput}
                spellCheck={false}
                placeholder={fallback}
                value={draft ?? saved}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => {
                    if (draft !== null && draft !== saved) save(draft);
                    setDraft(null);
                }}
            />
        </SettingRow>
    );
}

export function BulkMethodRow() {
    const [method, setMethod] = useDownloadSetting('bulkDownloadMethod');
    return (
        <SettingRow label="Bulk Download Method" description="How multiple tracks are saved">
            <Select
                aria-label="Bulk Download Method"
                className={rows.select}
                options={METHODS}
                value={method}
                onValueChange={(value) => setMethod(value as BulkDownloadMethod)}
            />
        </SettingRow>
    );
}

export function RememberFolderRow() {
    const method = useDownloads((state) => state.settings.bulkDownloadMethod);
    if (method !== 'folder') return null;
    return (
        <>
            <DownloadToggle
                setting="rememberBulkDownloadFolder"
                label="Remember Last Folder"
                description="Reuse the last folder chosen with Folder Picker"
            />
            <SettingRow label="Reset Saved Folder" description="Forget the remembered folder">
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                        void saveFolderHandle('bulk_download_folder_handle', null).then(() =>
                            toast.success('Saved folder cleared')
                        )
                    }
                >
                    Reset
                </Button>
            </SettingRow>
        </>
    );
}

export function SinglesToFolderRow() {
    const method = useDownloads((state) => state.settings.bulkDownloadMethod);
    if (!usesFolder(method)) return null;
    return (
        <DownloadToggle
            setting="downloadSinglesToFolder"
            label="Single Downloads to Folder"
            description="Save single tracks to the folder instead of the browser"
        />
    );
}

export function ForceZipBlobRow() {
    const method = useDownloads((state) => state.settings.bulkDownloadMethod);
    if (method !== 'zip') return null;
    return (
        <DownloadToggle
            setting="forceZipBlob"
            label="Force ZIP as Blob"
            description="Build ZIPs in memory; use if streaming fails"
        />
    );
}

export const FilenameTemplateRow = () => (
    <TemplateRow
        setting="filenameTemplate"
        label="Filename Template"
        tokens="{discNumber}, {trackNumber}, {artist}, {title}, {album}"
        fallback={DEFAULT_FILENAME_TEMPLATE}
    />
);

export const FolderTemplateRow = () => (
    <TemplateRow
        setting="folderTemplate"
        label="Folder Template"
        tokens="{albumTitle}, {albumArtist}, {year}; use / for subfolders"
        fallback={DEFAULT_FOLDER_TEMPLATE}
    />
);

export const WriteArtistsSeparatelyRow = () => (
    <DownloadToggle
        setting="writeArtistsSeparately"
        label="Write Artists Separately"
        description="Write each artist as its own tag (needs player support)"
    />
);

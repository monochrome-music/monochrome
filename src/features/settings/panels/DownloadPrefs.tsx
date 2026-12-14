import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BulkDownloadMethod, DownloadSettings } from '@/engine/downloads/settings';
import { DEFAULT_FILENAME_TEMPLATE, DEFAULT_FOLDER_TEMPLATE, saveFolderHandle } from '@/engine/downloads/settings';
import type { MessageKey } from '@/i18n/keys';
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

const METHODS: { value: BulkDownloadMethod; label: MessageKey }[] = [
    { value: 'zip', label: 'settings.downloads.bulkMethod.options.zip' },
    { value: 'folder', label: 'settings.downloads.bulkMethod.options.folder' },
    { value: 'local', label: 'settings.downloads.bulkMethod.options.local' },
    { value: 'individual', label: 'settings.downloads.bulkMethod.options.individual' },
];

interface DownloadToggleProps {
    setting: BoolKey;
    labelKey: MessageKey;
    descriptionKey: MessageKey;
}

function DownloadToggle({ setting, labelKey, descriptionKey }: DownloadToggleProps) {
    const { t } = useTranslation();
    const [value, setValue] = useDownloadSetting(setting);
    return <SwitchRow label={t(labelKey)} description={t(descriptionKey)} checked={value} onCheckedChange={setValue} />;
}

function TemplateRow({
    setting,
    labelKey,
    tokensKey,
    fallback,
}: {
    setting: TemplateKey;
    labelKey: MessageKey;
    tokensKey: MessageKey;
    fallback: string;
}) {
    const { t } = useTranslation();
    const [saved, save] = useDownloadSetting(setting);
    const [draft, setDraft] = useState<string | null>(null);
    return (
        <SettingRow label={t(labelKey)} description={t(tokensKey)} wide>
            <Input
                aria-label={t(labelKey)}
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
    const { t } = useTranslation();
    const [method, setMethod] = useDownloadSetting('bulkDownloadMethod');
    return (
        <SettingRow
            label={t('settings.downloads.bulkMethod.label')}
            description={t('settings.downloads.bulkMethod.description')}
        >
            <Select
                aria-label={t('settings.downloads.bulkMethod.label')}
                className={rows.select}
                options={METHODS.map((option) => ({ value: option.value, label: t(option.label) }))}
                value={method}
                onValueChange={(value) => setMethod(value as BulkDownloadMethod)}
            />
        </SettingRow>
    );
}

export function RememberFolderRow() {
    const { t } = useTranslation();
    const method = useDownloads((state) => state.settings.bulkDownloadMethod);
    if (method !== 'folder') return null;
    return (
        <>
            <DownloadToggle
                setting="rememberBulkDownloadFolder"
                labelKey="settings.downloads.rememberFolder.label"
                descriptionKey="settings.downloads.rememberFolder.toggleDescription"
            />
            <SettingRow
                label={t('settings.downloads.rememberFolder.reset.label')}
                description={t('settings.downloads.rememberFolder.reset.description')}
            >
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                        void saveFolderHandle('bulk_download_folder_handle', null).then(() =>
                            toast.success(t('settings.downloads.rememberFolder.reset.done'))
                        )
                    }
                >
                    {t('settings.downloads.rememberFolder.reset.action')}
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
            labelKey="settings.downloads.singlesToFolder.label"
            descriptionKey="settings.downloads.singlesToFolder.description"
        />
    );
}

export function ForceZipBlobRow() {
    const method = useDownloads((state) => state.settings.bulkDownloadMethod);
    if (method !== 'zip') return null;
    return (
        <DownloadToggle
            setting="forceZipBlob"
            labelKey="settings.downloads.forceZipBlob.label"
            descriptionKey="settings.downloads.forceZipBlob.toggleDescription"
        />
    );
}

export const FilenameTemplateRow = () => (
    <TemplateRow
        setting="filenameTemplate"
        labelKey="settings.downloads.filenameTemplate.label"
        tokensKey="settings.downloads.filenameTemplate.tokens"
        fallback={DEFAULT_FILENAME_TEMPLATE}
    />
);

export const FolderTemplateRow = () => (
    <TemplateRow
        setting="folderTemplate"
        labelKey="settings.downloads.folderTemplate.label"
        tokensKey="settings.downloads.folderTemplate.tokens"
        fallback={DEFAULT_FOLDER_TEMPLATE}
    />
);

export const WriteArtistsSeparatelyRow = () => (
    <DownloadToggle
        setting="writeArtistsSeparately"
        labelKey="settings.downloads.writeArtistsSeparately.label"
        descriptionKey="settings.downloads.writeArtistsSeparately.toggleDescription"
    />
);

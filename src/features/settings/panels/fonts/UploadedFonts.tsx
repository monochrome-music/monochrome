import { Trash2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n';
import { readFontFile } from '@/features/theme/fonts';
import { getSettingValue, setSettingValue, useSetting } from '@/stores/settings';
import { Button, confirm, IconButton, toast } from '@/ui';
import { pickFile } from '../../files';
import { SettingRow } from '../../rows/SettingRow';
import styles from './Fonts.module.css';

const applyFont = (fontId: string, family: string) =>
    setSettingValue('fontConfig', { type: 'uploaded', family, fontId });

const uploadFont = async () => {
    const file = await pickFile('.woff,.woff2,.ttf,.otf');
    if (!file) return;
    try {
        const font = await readFontFile(file);
        const fontId = `uploaded-${font.uploadedAt}`;
        setSettingValue('customFonts', { ...getSettingValue('customFonts'), [fontId]: font });
        applyFont(fontId, font.name);
    } catch {
        toast.error(i18n.t('settings.appearance.font.uploaded.failed'));
    }
};

const deleteFont = async (fontId: string, name: string) => {
    const ok = await confirm({
        title: i18n.t('settings.appearance.font.uploaded.deleteConfirm', { name }),
        confirmLabel: i18n.t('common.actions.delete'),
        danger: true,
    });
    if (!ok) return;
    const remaining = Object.entries(getSettingValue('customFonts')).filter(([id]) => id !== fontId);
    setSettingValue('customFonts', Object.fromEntries(remaining));
};

export function UploadedFonts() {
    const { t } = useTranslation();
    const config = useSetting('fontConfig');
    const fonts = Object.entries(useSetting('customFonts'));
    const activeId = config.type === 'uploaded' ? config.fontId : null;

    return (
        <>
            <SettingRow
                label={t('settings.appearance.font.uploaded.label')}
                description={t('settings.appearance.font.uploaded.description')}
            >
                <Button size="sm" icon={<Upload />} onClick={() => void uploadFont()}>
                    {t('settings.appearance.font.uploaded.upload')}
                </Button>
            </SettingRow>
            {fonts.length > 0 && (
                <div className={styles.fonts}>
                    {fonts.map(([id, font]) => (
                        <div key={id} className={styles.font} data-active={id === activeId || undefined}>
                            <button
                                type="button"
                                className={styles.use}
                                aria-pressed={id === activeId}
                                onClick={() => applyFont(id, font.name)}
                            >
                                {font.name}
                            </button>
                            <IconButton
                                label={t('settings.appearance.font.uploaded.delete', { name: font.name })}
                                icon={<Trash2 />}
                                size="sm"
                                onClick={() => void deleteFont(id, font.name)}
                            />
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

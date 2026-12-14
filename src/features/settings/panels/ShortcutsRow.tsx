import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { ShortcutsModal } from './ShortcutsModal';

export function ShortcutsRow() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    return (
        <SettingRow
            label={t('settings.system.shortcuts.label')}
            description={t('settings.system.shortcuts.description')}
        >
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                {t('settings.system.shortcuts.customize')}
            </Button>
            <ShortcutsModal open={open} onClose={() => setOpen(false)} />
        </SettingRow>
    );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkDesktopUpdate, installDesktopUpdate } from '@/engine/desktop';
import { Button, toast } from '@/ui';

export function UpdateButton() {
    const { t } = useTranslation();
    const [busy, setBusy] = useState(false);
    const [version, setVersion] = useState<string | null>(null);

    const run = async () => {
        setBusy(true);
        try {
            if (version) {
                await installDesktopUpdate();
                return;
            }
            const found = await checkDesktopUpdate();
            setVersion(found);
            if (!found) toast(t('settings.system.about.latest'));
        } catch {
            toast.error(t(version ? 'shell.update.failed' : 'settings.system.about.checkFailed'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Button size="sm" variant={version ? 'primary' : undefined} loading={busy} onClick={() => void run()}>
            {version ? t('shell.update.action') : t('settings.system.about.check')}
        </Button>
    );
}

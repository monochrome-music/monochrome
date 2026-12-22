import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isDesktopDiscordEnabled, setDesktopDiscord } from '@/engine/desktop';
import { SwitchRow } from '../rows/SwitchRow';

export function DiscordRow() {
    const { t } = useTranslation();
    const [on, setOn] = useState(true);
    useEffect(() => {
        const sync = () => void isDesktopDiscordEnabled().then(setOn);
        sync();
        window.addEventListener('focus', sync);
        return () => window.removeEventListener('focus', sync);
    }, []);
    return (
        <SwitchRow
            label={t('engine.desktop.tray.enableDiscord')}
            checked={on}
            onCheckedChange={(next) => {
                setOn(next);
                setDesktopDiscord(next);
            }}
        />
    );
}

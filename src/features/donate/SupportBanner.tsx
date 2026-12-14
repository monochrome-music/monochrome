import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { countPlayForDonationPrompt } from '@/engine/donations/prompt';
import { createPlaybackEvents } from '@/engine/playback/adapters';
import { getPlayer } from '@/engine/playback/player';
import { Button } from '@/ui';
import styles from './SupportBanner.module.css';

export function SupportBanner() {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(false);
    const [, navigate] = useLocation();

    useEffect(
        () =>
            createPlaybackEvents(getPlayer()).onTrackStart(() => {
                if (countPlayForDonationPrompt()) setVisible(true);
            }),
        []
    );

    if (!visible) return null;

    const donate = () => {
        setVisible(false);
        navigate('/donate');
    };

    return (
        <div className={styles.banner} role="status">
            <div className={styles.title}>{t('account.donate.banner.title')}</div>
            <p className={styles.text}>{t('account.donate.banner.text')}</p>
            <div className={styles.actions}>
                <Button size="sm" onClick={() => setVisible(false)}>
                    {t('account.donate.banner.later')}
                </Button>
                <Button size="sm" variant="primary" onClick={donate}>
                    {t('account.donate.title')}
                </Button>
            </div>
        </div>
    );
}

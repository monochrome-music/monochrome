import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { countPlayForDonationPrompt } from '@/engine/donations/prompt';
import { createPlaybackEvents } from '@/engine/playback/adapters';
import { getPlayer } from '@/engine/playback/player';
import { Button } from '@/ui';
import styles from './SupportBanner.module.css';

export function SupportBanner() {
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
            <div className={styles.title}>Support Monochrome</div>
            <p className={styles.text}>
                Enjoying the music? Monochrome is free, has no ads, and runs entirely on donations.
            </p>
            <div className={styles.actions}>
                <Button size="sm" onClick={() => setVisible(false)}>
                    Maybe Later
                </Button>
                <Button size="sm" variant="primary" onClick={donate}>
                    Donate
                </Button>
            </div>
        </div>
    );
}

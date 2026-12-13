import { useEffect } from 'react';
import { useLocation } from 'wouter';
import type { ReminderMethod } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import { Tabs } from '@/ui';
import { CardPanel } from './CardPanel';
import { CryptoPanel } from './CryptoPanel';
import styles from './Donate.module.css';
import { DonateSide } from './DonateSide';
import { DonationHistory } from './DonationHistory';
import { METHODS } from './methods';
import { ReminderModal } from './ReminderModal';
import { ReminderSection } from './ReminderSection';

export default function DonatePage() {
    const [location, navigate] = useLocation();
    const method: ReminderMethod = location === '/donate/card' ? 'card' : 'crypto';

    useEffect(() => {
        const { loadGoal, loadCoins, loadHistory, watch } = useDonations.getState();
        void loadGoal(true);
        void loadCoins();
        void loadHistory();
        return watch();
    }, []);

    const select = (next: ReminderMethod) => navigate(next === 'card' ? '/donate/card' : '/donate', { replace: true });

    return (
        <div className={styles.page}>
            <div className={styles.layout}>
                <DonateSide />
                <div className={styles.main}>
                    <Tabs items={METHODS} value={method} onChange={select} label="Payment method" />
                    <section role="tabpanel" className={styles.panel}>
                        {method === 'crypto' ? <CryptoPanel /> : <CardPanel />}
                    </section>
                    <DonationHistory onOpen={() => select('crypto')} />
                </div>
                <ReminderSection method={method} />
            </div>
            <ReminderModal />
        </div>
    );
}

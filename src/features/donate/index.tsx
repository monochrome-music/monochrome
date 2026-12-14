import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'wouter';
import type { ReminderMethod } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import styles from './Donate.module.css';
import { DonateEmbed } from './DonateEmbed';
import { DonateHero } from './DonateSide';
import { DonationHistory } from './DonationHistory';
import { OtherWays } from './OtherWays';
import { ReminderSection } from './ReminderSection';

const ID = /^[A-Za-z0-9]{8,40}$/;

export default function DonatePage() {
    const [location, navigate] = useLocation();
    const params = useParams<{ id?: string }>();
    const method: ReminderMethod = location === '/donate/card' ? 'card' : 'crypto';
    const initial = params.id && (params.id === 'card' || ID.test(params.id)) ? params.id : '';
    const [frame, setFrame] = useState({ path: initial, key: 0 });

    useEffect(() => {
        const { loadGoal, loadHistory } = useDonations.getState();
        void loadGoal(true);
        void loadHistory();
    }, []);

    const onPath = (path: string) => {
        const id = ID.test(path) ? path : '';
        navigate(id ? `/donate/${id}` : '/donate', { replace: true });
        if (id) void useDonations.getState().track(id);
    };

    const open = (id: string) => {
        navigate(`/donate/${id}`, { replace: true });
        setFrame((f) => ({ path: id, key: f.key + 1 }));
    };

    return (
        <div className={styles.page}>
            <DonateHero />
            <div className={styles.layout}>
                <div className={styles.main}>
                    <DonateEmbed key={frame.key} path={frame.path} onPath={onPath} />
                </div>
                <aside className={styles.aside}>
                    <DonationHistory current={params.id} onOpen={open} />
                    <ReminderSection method={method} />
                    <OtherWays />
                </aside>
            </div>
        </div>
    );
}

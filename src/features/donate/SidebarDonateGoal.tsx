import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { goalPercent } from '@/engine/donations/format';
import { useDonations } from '@/stores/donations';
import { ProgressBar } from '@/ui';
import styles from './SidebarDonateGoal.module.css';

export function SidebarDonateGoal() {
    const [location] = useLocation();
    const goal = useDonations((state) => state.goal);
    const loadGoal = useDonations((state) => state.loadGoal);

    useEffect(() => void loadGoal(), [location, loadGoal]);

    const percent = goal ? goalPercent(goal) : 0;
    return (
        <div className={styles.goal} aria-hidden="true">
            <ProgressBar value={percent / 100} label="Donation goal" className={styles.track} />
            <span>{`${percent.toFixed(0)}%`}</span>
        </div>
    );
}

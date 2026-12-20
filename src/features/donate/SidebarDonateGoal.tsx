import { useEffect, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { goalPercent, recurringPercent } from '@/engine/donations/format';
import { formatNumber } from '@/i18n/format';
import { useDonations } from '@/stores/donations';
import styles from './SidebarDonateGoal.module.css';

const formatPercent = (percent: number) => formatNumber(percent / 100, { style: 'percent', maximumFractionDigits: 0 });

export function SidebarDonateGoal() {
    const { t } = useTranslation();
    const [location] = useLocation();
    const goal = useDonations((state) => state.goal);
    const loadGoal = useDonations((state) => state.loadGoal);

    useEffect(() => void loadGoal(), [location, loadGoal]);

    const percent = goal ? goalPercent(goal) : 0;
    const recurring = goal ? recurringPercent(goal) : 0;
    return (
        <div className={styles.goal} aria-hidden="true">
            <div
                className={styles.track}
                title={t('account.donate.goal')}
                style={{ '--total': `${percent}%`, '--recurring': `${recurring}%` } as CSSProperties}
            >
                <span className={styles.oneTime} />
                <span className={styles.recurring} />
            </div>
            <span>{formatPercent(percent)}</span>
        </div>
    );
}

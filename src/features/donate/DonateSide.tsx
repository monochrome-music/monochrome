import { formatUsd, goalPercent, goalTarget } from '@/engine/donations/format';
import { useDonations } from '@/stores/donations';
import { ProgressBar } from '@/ui';
import styles from './Donate.module.css';
import { Supporters } from './Supporters';

export function DonateSide() {
    const goal = useDonations((state) => state.goal);
    const percent = goal ? goalPercent(goal) : 0;
    return (
        <aside className={styles.side}>
            <h1 className={styles.title}>Support Monochrome</h1>
            <p className={styles.lede}>
                Monochrome is and always will be free with no ads. Please consider donating to help cover our servers
                and infrastructure.
            </p>
            <section className={styles.goal} aria-label="Donation goal">
                <p className={styles.raised}>{formatUsd(goal?.raised ?? 0)}</p>
                <p className={styles.target}>{goal ? goalTarget(goal) : 'raised of goal'}</p>
                <div className={styles.bar}>
                    <ProgressBar value={percent / 100} label="Donation goal progress" className={styles.track} />
                    <span className={styles.percent}>{`${percent.toFixed(percent < 10 ? 1 : 0)}%`}</span>
                </div>
                {goal && <Supporters supporters={goal.supporters} />}
            </section>
        </aside>
    );
}

import type { CSSProperties } from 'react';
import { formatUsd, goalPercent, uniqueSupporters } from '@/engine/donations/format';
import { useDonations } from '@/stores/donations';
import { Avatar } from '@/ui';
import styles from './Donate.module.css';

const MAX_FACES = 5;

function SupporterStack() {
    const supporters = useDonations((state) => state.goal?.supporters);
    const people = uniqueSupporters(supporters);
    if (!people.length) return null;
    const names = people.slice(0, 3).map((person) => person.name);
    const rest = people.length - names.length;
    return (
        <div className={styles.supporters}>
            <span className={styles.faces}>
                {people.slice(0, MAX_FACES).map((person) => (
                    <Avatar key={person.id || person.name} src={person.avatar} name={person.name} size="sm" />
                ))}
            </span>
            <span className={styles.thanks}>
                Thanks to <b>{names.join(', ')}</b>
                {rest > 0 && ` and ${rest} more`}
            </span>
        </div>
    );
}

function Goal() {
    const goal = useDonations((state) => state.goal);
    const percent = goal ? goalPercent(goal) : 0;
    const count = goal ? Number(goal.count) || 0 : 0;
    return (
        <section className={styles.goal} aria-label="Donation goal">
            <div className={styles.goalHead}>
                <p className={styles.raised}>
                    {formatUsd(goal?.raised ?? 0)}
                    <span className={styles.of}>raised of {goal ? formatUsd(goal.goal) : '—'}</span>
                </p>
                <span className={styles.percent}>{`${percent.toFixed(percent < 10 ? 1 : 0)}%`}</span>
            </div>
            <div
                className={styles.bar}
                role="meter"
                aria-label="Donation goal progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
            >
                <span className={styles.fill} style={{ '--fill': `${Math.max(percent, 1)}%` } as CSSProperties} />
            </div>
            <p className={styles.goalMeta}>
                {count ? `${count} donation${count === 1 ? '' : 's'}` : 'No donations yet'}
            </p>
            <SupporterStack />
        </section>
    );
}

export function DonateHero() {
    return (
        <header className={styles.hero}>
            <h1 className={styles.title}>Donate</h1>
            <p className={styles.lede}>Monochrome has no ads or subscriptions. Donations pay for the servers.</p>
            <Goal />
        </header>
    );
}

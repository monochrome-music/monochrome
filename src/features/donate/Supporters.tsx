import { uniqueSupporters } from '@/engine/donations/format';
import type { Supporter } from '@/engine/donations/types';
import { Avatar } from '@/ui';
import styles from './Donate.module.css';

export function Supporters({ supporters }: { supporters: readonly Supporter[] | undefined }) {
    const people = uniqueSupporters(supporters);
    if (!people.length) return null;
    return (
        <div className={styles.supporters}>
            <span className={styles.supportersLabel}>Thanks to</span>
            {people.map((person) => (
                <span key={person.id || person.name} className={styles.supporter}>
                    <Avatar src={person.avatar} name={person.name} size="sm" />
                    {person.name}
                </span>
            ))}
        </div>
    );
}

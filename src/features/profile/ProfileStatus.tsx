import { Link } from 'wouter';
import { Cover } from '@/ui';
import styles from './Profile.module.css';
import { parseStatus } from './statusItem';

export function ProfileStatus({ status }: { status: string }) {
    const parsed = parseStatus(status);
    if (!parsed) return null;
    if (typeof parsed === 'string') return <div className={styles.status}>Listening to: {parsed}</div>;
    return (
        <div className={styles.status}>
            <span className={styles.statusLabel}>Listening to</span>
            {parsed.image && <Cover src={parsed.image} size="xs" />}
            {parsed.link.startsWith('/') ? (
                <Link href={parsed.link} className={styles.statusLink}>
                    {parsed.text || parsed.title}
                </Link>
            ) : (
                <span className={styles.statusLink}>{parsed.text || parsed.title}</span>
            )}
        </div>
    );
}

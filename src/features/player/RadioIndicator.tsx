import { usePlayer } from '@/stores/player';
import { Spinner } from '@/ui';
import styles from './RadioIndicator.module.css';

export function RadioIndicator() {
    const loading = usePlayer((state) => state.radioLoading);
    if (!loading) return null;
    return (
        <div className={styles.indicator} role="status">
            <Spinner size="sm" label="" />
            <span>Finding more songs for you...</span>
        </div>
    );
}

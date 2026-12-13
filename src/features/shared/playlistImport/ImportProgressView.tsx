import type { ImportProgress } from '@/engine/import';
import { ProgressBar } from '@/ui';
import styles from './PlaylistImport.module.css';

export function ImportProgressView({ progress }: { progress: ImportProgress }) {
    const fraction = progress.total > 0 ? progress.current / progress.total : null;
    return (
        <div className={styles.progress} aria-live="polite">
            <div className={styles.progressHead}>
                <span className={styles.progressLabel}>{progress.label}</span>
                {progress.total > 0 && (
                    <span className={styles.progressCount}>
                        {progress.current} / {progress.total}
                    </span>
                )}
            </div>
            <ProgressBar value={fraction} label="Import progress" />
            {progress.detail && <span className={styles.hint}>{progress.detail}</span>}
        </div>
    );
}

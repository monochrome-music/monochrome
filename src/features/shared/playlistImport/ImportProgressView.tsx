import { useTranslation } from 'react-i18next';
import type { ImportProgress } from '@/engine/import';
import { formatNumber } from '@/i18n/format';
import { ProgressBar } from '@/ui';
import styles from './PlaylistImport.module.css';

export function ImportProgressView({ progress }: { progress: ImportProgress }) {
    const fraction = progress.total > 0 ? progress.current / progress.total : null;
    const { t } = useTranslation();
    return (
        <div className={styles.progress} aria-live="polite">
            <div className={styles.progressHead}>
                <span className={styles.progressLabel}>{progress.label}</span>
                {progress.total > 0 && (
                    <span className={styles.progressCount}>
                        {t('shared.import.progressCount', {
                            current: formatNumber(progress.current),
                            total: formatNumber(progress.total),
                        })}
                    </span>
                )}
            </div>
            <ProgressBar value={fraction} label={t('shared.import.progress')} />
            {progress.detail && <span className={styles.hint}>{progress.detail}</span>}
        </div>
    );
}

import { useTranslation } from 'react-i18next';
import { howToFor } from './howToText';
import styles from './Eq.module.css';
import type { EqMode } from './useEq';

export function EqHowTo({ mode }: { mode: EqMode }) {
    const { t } = useTranslation();
    const howTo = howToFor(mode);
    if (!howTo) return null;
    const { title, steps, tips } = howTo;
    return (
        <section className={styles.howTo} aria-label={t('settings.eq.howTo.label')}>
            <h4 className={styles.howToTitle}>{t(title)}</h4>
            <ol className={styles.howToSteps}>
                {steps.map((step) => (
                    <li key={step}>{t(step)}</li>
                ))}
            </ol>
            {tips.map((tip) => (
                <p key={tip} className={styles.meta}>
                    {t(tip)}
                </p>
            ))}
        </section>
    );
}

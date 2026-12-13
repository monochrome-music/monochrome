import { howToFor } from './howToText';
import styles from './Eq.module.css';
import type { EqMode } from './useEq';

export function EqHowTo({ mode }: { mode: EqMode }) {
    const howTo = howToFor(mode);
    if (!howTo) return null;
    const { title, steps, tips } = howTo;
    return (
        <section className={styles.howTo} aria-label="How to use">
            <h4 className={styles.howToTitle}>{title}</h4>
            <ol className={styles.howToSteps}>
                {steps.map((step) => (
                    <li key={step}>{step}</li>
                ))}
            </ol>
            {tips.map((tip) => (
                <p key={tip} className={styles.meta}>
                    {tip}
                </p>
            ))}
        </section>
    );
}

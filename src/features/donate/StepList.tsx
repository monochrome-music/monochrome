import { Check } from 'lucide-react';
import { DONATION_STEPS } from '@/engine/donations/status';
import styles from './Crypto.module.css';

const stateOf = (index: number, step: number, failed: boolean) => {
    if (failed && index === step) return 'failed';
    if (index < step || step === DONATION_STEPS.length) return 'done';
    return index === step ? 'active' : undefined;
};

export function StepList({ step, failed }: { step: number; failed: boolean }) {
    return (
        <ol className={styles.steps}>
            {DONATION_STEPS.map((label, index) => {
                const state = stateOf(index, step, failed);
                return (
                    <li
                        key={label}
                        data-state={state}
                        className={styles.step}
                        aria-current={state === 'active' ? 'step' : undefined}
                    >
                        <span className={styles.stepMark}>
                            {state === 'done' ? <Check aria-hidden="true" /> : index + 1}
                        </span>
                        {label}
                    </li>
                );
            })}
        </ol>
    );
}

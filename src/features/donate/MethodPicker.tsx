import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Check, Coins, Gift } from 'lucide-react';
import type { ReminderMethod } from '@/engine/donations/types';
import styles from './Donate.module.css';

const OPTIONS: { value: ReminderMethod; title: string; detail: string; icon: typeof Coins }[] = [
    { value: 'crypto', title: 'Crypto', detail: 'Bitcoin, Monero, USDT and more', icon: Coins },
    { value: 'card', title: 'Gift card', detail: 'Razer Gold or Apple gift cards', icon: Gift },
];

export function MethodPicker({ value, onChange }: { value: ReminderMethod; onChange: (next: ReminderMethod) => void }) {
    return (
        <RadioGroup
            aria-label="Payment method"
            className={styles.methods}
            value={value}
            onValueChange={(next) => onChange(next as ReminderMethod)}
        >
            {OPTIONS.map(({ value: option, title, detail, icon: Icon }) => (
                <Radio.Root key={option} value={option} className={styles.method}>
                    <span className={styles.methodIcon}>
                        <Icon aria-hidden="true" />
                    </span>
                    <span className={styles.methodText}>
                        <span className={styles.methodTitle}>{title}</span>
                        <span className={styles.methodDetail}>{detail}</span>
                    </span>
                    <Radio.Indicator className={styles.methodCheck} keepMounted>
                        <Check aria-hidden="true" />
                    </Radio.Indicator>
                </Radio.Root>
            ))}
        </RadioGroup>
    );
}

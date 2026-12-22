import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanAmount, formatMoney, parseAmount } from '@/engine/donations/format';
import { Tabs } from '@/ui';
import { defaultAmount, isMonthlyDraft, PRESETS, type Draft, type PatchDraft } from './draft';
import styles from './Donate.module.css';

const EURO = '€';

type Frequency = 'monthly' | 'once';

interface AmountPickerProps {
    draft: Draft;
    patch: PatchDraft;
    error?: string;
}

export function AmountPicker({ draft, patch, error }: AmountPickerProps) {
    const { t } = useTranslation();
    const id = useId();
    const monthly = isMonthlyDraft(draft);
    const value = parseAmount(draft.amount);
    const presets = monthly ? PRESETS.monthly : PRESETS.once;

    const trailing = !formatMoney(1)
        .replace(/\p{Cf}/gu, '')
        .startsWith(EURO);

    const setFrequency = (next: Frequency) => {
        const wanted = next === 'monthly';
        const untouched = draft.amount === defaultAmount(draft.monthly);
        patch({ monthly: wanted, ...(untouched && { amount: defaultAmount(wanted) }) });
    };

    return (
        <div className={styles.stack}>
            {draft.method === 'card' && (
                <Tabs<Frequency>
                    items={[
                        { value: 'monthly', label: t('account.donate.amount.monthly') },
                        { value: 'once', label: t('account.donate.amount.once') },
                    ]}
                    value={draft.monthly ? 'monthly' : 'once'}
                    onChange={setFrequency}
                    label={t('account.donate.amount.frequency')}
                    variant="pill"
                    className={styles.segments}
                />
            )}
            <div className={styles.amount} data-invalid={error ? '' : undefined}>
                <label className={styles.srOnly} htmlFor={id}>
                    {t('account.donate.amount.label')}
                </label>
                <span className={styles.currency} data-trailing={trailing || undefined} aria-hidden="true">
                    {EURO}
                </span>
                <input
                    id={id}
                    className={styles.amountInput}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    size={Math.max(1, draft.amount.length)}
                    value={draft.amount}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={(event) => patch({ amount: cleanAmount(event.target.value) })}
                />
                {monthly && <span className={styles.per}>{t('account.donate.amount.perMonth')}</span>}
            </div>
            {error && (
                <p className={styles.error} id={`${id}-error`} role="alert">
                    {error}
                </p>
            )}
            <div className={styles.presets}>
                {presets.map((preset) => (
                    <button
                        key={preset}
                        type="button"
                        className={styles.preset}
                        aria-pressed={preset === value}
                        onClick={() => patch({ amount: String(preset) })}
                    >
                        {formatMoney(preset)}
                    </button>
                ))}
            </div>
        </div>
    );
}

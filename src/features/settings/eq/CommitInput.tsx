import { useId, useState } from 'react';
import { Field, Input } from '@/ui';
import styles from './Eq.module.css';

interface CommitInputProps {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    hideLabel?: boolean;
    onCommit: (value: number) => void;
}

export function CommitInput({ label, value, min, max, step, hideLabel, onCommit }: CommitInputProps) {
    const [draft, setDraft] = useState<string | null>(null);
    const commit = () => {
        if (draft === null) return;
        const next = Number(draft);
        setDraft(null);
        if (Number.isFinite(next) && next !== value) onCommit(next);
    };
    const id = useId();
    const input = (
        <Input
            id={id}
            type="number"
            aria-label={hideLabel ? label : undefined}
            wrapperClassName={styles.numberField}
            min={min}
            max={max}
            step={step}
            value={draft ?? value}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => event.key === 'Enter' && commit()}
        />
    );
    if (hideLabel) return input;
    return (
        <Field label={label} htmlFor={id}>
            {input}
        </Field>
    );
}

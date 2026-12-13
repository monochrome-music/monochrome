import { useId } from 'react';
import { Field, Input } from '@/ui';
import type { UsernameCheck } from './useUsernameCheck';

const MESSAGES: Partial<Record<UsernameCheck, { error?: string; hint?: string }>> = {
    empty: { error: 'Username cannot be empty' },
    invalid: { error: 'Use letters, numbers, dots, dashes or underscores' },
    taken: { error: 'Username is already taken' },
    checking: { hint: 'Checking availability…' },
    available: { hint: 'Username is available' },
    error: { hint: 'Could not check availability' },
};

interface UsernameFieldProps {
    value: string;
    check: UsernameCheck;
    onChange: (value: string) => void;
}

export function UsernameField({ value, check, onChange }: UsernameFieldProps) {
    const id = useId();
    const message = MESSAGES[check];
    return (
        <Field label="Username" htmlFor={id} error={message?.error} hint={message?.hint}>
            <Input
                id={id}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                invalid={!!message?.error}
                autoComplete="username"
                spellCheck={false}
                required
            />
        </Field>
    );
}

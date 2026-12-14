import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Input } from '@/ui';
import type { MessageKey } from '@/i18n/keys';
import type { UsernameCheck } from './useUsernameCheck';

const MESSAGES: Partial<Record<UsernameCheck, { error?: MessageKey; hint?: MessageKey }>> = {
    empty: { error: 'account.profile.username.empty' },
    invalid: { error: 'account.profile.username.invalid' },
    taken: { error: 'account.profile.username.taken' },
    checking: { hint: 'account.profile.username.checking' },
    available: { hint: 'account.profile.username.available' },
    error: { hint: 'account.profile.username.checkFailed' },
};

interface UsernameFieldProps {
    value: string;
    check: UsernameCheck;
    onChange: (value: string) => void;
}

export function UsernameField({ value, check, onChange }: UsernameFieldProps) {
    const { t } = useTranslation();
    const id = useId();
    const message = MESSAGES[check];
    return (
        <Field
            label={t('account.profile.username.label')}
            htmlFor={id}
            error={message?.error && t(message.error)}
            hint={message?.hint && t(message.hint)}
        >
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

import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/ui';
import styles from './CollaborateModal.module.css';

const MAX_LENGTH = 64;

export function DisplayNameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <div className={styles.section}>
            <label className={styles.heading} htmlFor={id}>
                {t('shared.collaborate.yourName')}
            </label>
            <Input
                id={id}
                value={value}
                maxLength={MAX_LENGTH}
                autoComplete="nickname"
                onChange={(event) => onChange(event.target.value)}
            />
            <p className={styles.hint}>{t('shared.collaborate.yourNameHint')}</p>
        </div>
    );
}

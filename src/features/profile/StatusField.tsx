import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Cover, Field, IconButton } from '@/ui';
import { CatalogPicker } from './CatalogPicker';
import styles from './EditProfile.module.css';
import { parseStatus, statusFor } from './statusItem';

export function StatusField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const { t } = useTranslation();
    const status = parseStatus(value);
    return (
        <Field label={t('account.profile.status.listeningTo')} hint={t('account.profile.status.hint')}>
            {status ? (
                <div className={styles.preview}>
                    {typeof status === 'string' ? (
                        <span className={styles.resultTitle}>{status}</span>
                    ) : (
                        <>
                            <Cover src={status.image} size="xs" />
                            <span className={styles.resultText}>
                                <span className={styles.resultTitle}>{status.title}</span>
                                <span className={styles.resultSub}>{status.subtitle}</span>
                            </span>
                        </>
                    )}
                    <IconButton
                        label={t('account.profile.status.clear')}
                        icon={<X />}
                        size="sm"
                        variant="ghost"
                        onClick={() => onChange('')}
                    />
                </div>
            ) : (
                <CatalogPicker
                    includeTracks
                    placeholder={t('account.profile.status.search')}
                    onPick={(item) => onChange(JSON.stringify(statusFor(item)))}
                />
            )}
        </Field>
    );
}

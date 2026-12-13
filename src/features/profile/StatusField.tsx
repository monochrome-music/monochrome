import { X } from 'lucide-react';
import { Cover, Field, IconButton } from '@/ui';
import { CatalogPicker } from './CatalogPicker';
import styles from './EditProfile.module.css';
import { parseStatus, statusFor } from './statusItem';

export function StatusField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const status = parseStatus(value);
    return (
        <Field label="Listening to" hint="Pick a song or album to show on your profile">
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
                        label="Clear status"
                        icon={<X />}
                        size="sm"
                        variant="ghost"
                        onClick={() => onChange('')}
                    />
                </div>
            ) : (
                <CatalogPicker
                    includeTracks
                    placeholder="Search songs or albums"
                    onPick={(item) => onChange(JSON.stringify(statusFor(item)))}
                />
            )}
        </Field>
    );
}

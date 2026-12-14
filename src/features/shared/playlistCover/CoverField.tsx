import { ImageUp } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Input, toast } from '@/ui';
import styles from '../FormModal.module.css';
import { uploadCover } from './uploadCover';

interface CoverFieldProps {
    id: string;
    value: string;
    onChange: (value: string) => void;
    onUploadingChange: (uploading: boolean) => void;
}

export function CoverField({ id, value, onChange, onUploadingChange }: CoverFieldProps) {
    const input = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const { t } = useTranslation();

    const pick = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setUploading(true);
        onUploadingChange(true);
        try {
            onChange(await uploadCover(file));
            toast.success(t('shared.cover.uploaded'));
        } catch (error) {
            toast.error(t('shared.cover.uploadFailed'), {
                description: error instanceof Error ? error.message : undefined,
            });
        } finally {
            setUploading(false);
            onUploadingChange(false);
        }
    };

    return (
        <Field
            label={t('shared.cover.label')}
            htmlFor={id}
            aside={<span className={styles.optional}>{t('shared.form.optional')}</span>}
        >
            <div className={styles.coverRow}>
                <Input
                    id={id}
                    type="url"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={t('shared.cover.placeholder')}
                />
                <Button icon={<ImageUp />} loading={uploading} onClick={() => input.current?.click()}>
                    {t('shared.cover.upload')}
                </Button>
                <input ref={input} type="file" accept="image/*" hidden onChange={(event) => void pick(event)} />
            </div>
        </Field>
    );
}

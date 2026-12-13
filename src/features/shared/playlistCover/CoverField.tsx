import { ImageUp } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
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

    const pick = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setUploading(true);
        onUploadingChange(true);
        try {
            onChange(await uploadCover(file));
            toast.success('Cover uploaded');
        } catch (error) {
            toast.error('Cover upload failed - try a URL', {
                description: error instanceof Error ? error.message : undefined,
            });
        } finally {
            setUploading(false);
            onUploadingChange(false);
        }
    };

    return (
        <Field label="Cover image" htmlFor={id} aside={<span className={styles.optional}>Optional</span>}>
            <div className={styles.coverRow}>
                <Input
                    id={id}
                    type="url"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder="Paste an image URL, or leave empty for a collage"
                />
                <Button icon={<ImageUp />} loading={uploading} onClick={() => input.current?.click()}>
                    Upload
                </Button>
                <input ref={input} type="file" accept="image/*" hidden onChange={(event) => void pick(event)} />
            </div>
        </Field>
    );
}

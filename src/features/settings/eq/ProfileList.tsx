import { Play, Save, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, Input } from '@/ui';
import styles from './Eq.module.css';

interface ProfileSaveBarProps {
    label: string;
    placeholder: string;
    value: string;
    disabled?: boolean;
    onChange: (value: string) => void;
    onSave: () => void;
}

export function ProfileSaveBar({ label, placeholder, value, disabled, onChange, onSave }: ProfileSaveBarProps) {
    const { t } = useTranslation();
    return (
        <div className={styles.toolbar}>
            <Input
                aria-label={label}
                placeholder={placeholder}
                wrapperClassName={styles.grow}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
            />
            <Button variant="secondary" icon={<Save />} disabled={disabled} onClick={onSave}>
                {t('settings.eq.profiles.save')}
            </Button>
        </div>
    );
}

interface ProfileItemProps {
    title: string;
    name: string;
    meta: string;
    current: boolean;
    loadLabel: string;
    onLoad: () => void;
    onDelete: () => void;
}

export function ProfileItem({ title, name, meta, current, loadLabel, onLoad, onDelete }: ProfileItemProps) {
    const { t } = useTranslation();
    return (
        <li className={styles.result} aria-current={current || undefined}>
            <span className={styles.grow}>
                {title}
                <span className={styles.meta}>{t('settings.format.metaSuffix', { meta })}</span>
            </span>
            <IconButton label={loadLabel} icon={<Play />} size="sm" onClick={onLoad} />
            <IconButton
                label={t('settings.eq.profiles.delete', { name })}
                icon={<Trash2 />}
                size="sm"
                onClick={onDelete}
            />
        </li>
    );
}

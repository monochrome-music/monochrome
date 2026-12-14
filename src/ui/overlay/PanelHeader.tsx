import clsx from 'clsx';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../controls/IconButton';
import styles from './PanelHeader.module.css';

interface PanelHeaderProps {
    title: ReactNode;
    titleId?: string;
    actions?: ReactNode;
    onClose?: () => void;
    className?: string;
}

export function PanelHeader({ title, titleId, actions, onClose, className }: PanelHeaderProps) {
    const { t } = useTranslation();
    return (
        <header className={clsx(styles.header, className)}>
            <h2 id={titleId} className={styles.title}>
                {title}
            </h2>
            <div className={styles.actions}>
                {actions}
                {onClose && <IconButton label={t('common.actions.close')} icon={<X />} size="sm" onClick={onClose} />}
            </div>
        </header>
    );
}

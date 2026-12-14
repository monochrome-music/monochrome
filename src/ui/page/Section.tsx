import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import styles from './Section.module.css';

interface SectionHeaderProps {
    title: ReactNode;
    href?: string;
    seeAllLabel?: string;
    actions?: ReactNode;
    id?: string;
}

function SectionHeader({ title, href, seeAllLabel, actions, id }: SectionHeaderProps) {
    const { t } = useTranslation();
    return (
        <div className={styles.header}>
            <h2 id={id} className={styles.title}>
                {title}
            </h2>
            {(actions || href) && (
                <div className={styles.actions}>
                    {actions}
                    {href && (
                        <Link href={href} className={styles.seeAll}>
                            {seeAllLabel ?? t('common.actions.seeAll')}
                        </Link>
                    )}
                </div>
            )}
        </div>
    );
}

interface SectionProps extends SectionHeaderProps {
    children: ReactNode;
    variant?: 'heading' | 'label';
    className?: string;
}

export function Section({ children, variant = 'heading', className, id, ...header }: SectionProps) {
    const titleId = id ? `${id}-title` : undefined;
    return (
        <section
            id={id}
            aria-labelledby={titleId}
            className={clsx(styles.section, variant === 'label' && styles.label, className)}
        >
            <SectionHeader id={titleId} {...header} />
            {children}
        </section>
    );
}

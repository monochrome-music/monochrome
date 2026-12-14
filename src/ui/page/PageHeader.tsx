import clsx from 'clsx';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Cover } from '../display/Cover';
import styles from './PageHeader.module.css';

interface PageHeaderProps {
    title: string;
    type?: ReactNode;
    cover?: string | null;
    coverSlot?: ReactNode;
    round?: boolean;
    meta?: ReactNode[];
    description?: ReactNode;
    actions?: ReactNode;
    aside?: ReactNode;
    backdrop?: string | null;
    children?: ReactNode;
    className?: string;
}

const SEPARATOR = '•';

export function PageHeader({
    title,
    type,
    cover,
    coverSlot,
    round = false,
    meta,
    description,
    actions,
    aside,
    backdrop,
    children,
    className,
}: PageHeaderProps) {
    const hasCover = coverSlot !== undefined || cover !== undefined;
    const items = (meta ?? []).filter((item) => item !== null && item !== undefined && item !== false && item !== '');
    const backdropStyle = backdrop ? ({ '--backdrop': `url("${backdrop}")` } as CSSProperties) : undefined;

    return (
        <header
            className={clsx(styles.header, hasCover && styles.withCover, className)}
            data-length={title.length > 60 ? 'very-long' : title.length > 30 ? 'long' : undefined}
        >
            {backdrop && <div className={styles.backdrop} style={backdropStyle} aria-hidden="true" />}
            {hasCover && (
                <div className={styles.cover}>
                    {coverSlot ?? <Cover src={cover} round={round} size="hero" eager alt="" />}
                </div>
            )}
            <div className={styles.details}>
                {type && <span className={styles.type}>{type}</span>}
                <h1 className={styles.title}>{title}</h1>
                {description && <div className={styles.description}>{description}</div>}
                {items.length > 0 && (
                    <div className={styles.meta}>
                        {items.map((item, index) => (
                            <Fragment key={index}>
                                {index > 0 && <span aria-hidden="true">{SEPARATOR}</span>}
                                <span className={styles.metaItem}>{item}</span>
                            </Fragment>
                        ))}
                    </div>
                )}
                {actions && <div className={styles.actions}>{actions}</div>}
                {children}
            </div>
            {aside && <div className={styles.aside}>{aside}</div>}
        </header>
    );
}

import clsx from 'clsx';
import type { MouseEventHandler, ReactNode } from 'react';
import { Link } from 'wouter';
import styles from './TextLink.module.css';

interface TextLinkProps {
    href: string;
    children: ReactNode;
    tone?: 'muted' | 'default';
    external?: boolean;
    className?: string;
    onClick?: MouseEventHandler<HTMLAnchorElement>;
}

export function TextLink({ href, children, tone = 'default', external = false, className, onClick }: TextLinkProps) {
    const classes = clsx(styles.link, styles[tone], className);
    if (external) {
        return (
            <a href={href} className={classes} target="_blank" rel="noreferrer">
                {children}
            </a>
        );
    }
    return (
        <Link href={href} className={classes} onClick={onClick}>
            {children}
        </Link>
    );
}

import type { ReactNode } from 'react';
import { Link } from 'wouter';
import styles from './Button.module.css';
import { buttonClass, type ButtonLook } from './buttonClass';

interface ButtonLinkProps extends ButtonLook {
    href: string;
    children: ReactNode;
    icon?: ReactNode;
    external?: boolean;
}

export function ButtonLink({ href, children, icon, external = false, ...look }: ButtonLinkProps) {
    const className = buttonClass(look);
    const content = (
        <>
            {icon}
            <span className={styles.label}>{children}</span>
        </>
    );
    if (external) {
        return (
            <a href={href} className={className} target="_blank" rel="noopener noreferrer">
                {content}
            </a>
        );
    }
    return (
        <Link href={href} className={className}>
            {content}
        </Link>
    );
}

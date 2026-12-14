import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../controls/IconButton';
import { StaggerContext, useStaggerGroup } from '../motion/stagger';
import { Section } from '../page/Section';
import styles from './Shelf.module.css';

interface ShelfProps {
    title: ReactNode;
    href?: string;
    seeAllLabel?: string;
    actions?: ReactNode;
    id?: string;
    itemWidth?: 'sm' | 'md';
    className?: string;
    children: ReactNode;
}

interface ScrollButtonProps {
    row: HTMLDivElement | null;
    direction: 1 | -1;
    disabled: boolean;
}

const inlineSign = (element: HTMLElement): 1 | -1 => (getComputedStyle(element).direction === 'rtl' ? -1 : 1);

function ScrollButton({ row, direction, disabled }: ScrollButtonProps) {
    const { t } = useTranslation();
    return (
        <IconButton
            label={direction < 0 ? t('shell.ui.shelf.scrollBackward') : t('shell.ui.shelf.scrollForward')}
            icon={direction < 0 ? <ChevronLeft className="rtl-mirror" /> : <ChevronRight className="rtl-mirror" />}
            size="sm"
            variant="outline"
            round
            disabled={disabled}
            onClick={() =>
                row?.scrollBy({ left: direction * inlineSign(row) * row.clientWidth * 0.85, behavior: 'smooth' })
            }
        />
    );
}

export function Shelf({ title, href, seeAllLabel, actions, id, itemWidth = 'md', className, children }: ShelfProps) {
    const [row, setRow] = useState<HTMLDivElement | null>(null);
    const [edges, setEdges] = useState({ start: true, end: true });
    const stagger = useStaggerGroup();

    const measure = useCallback(() => {
        if (!row) return;
        const offset = Math.abs(row.scrollLeft);
        const start = offset <= 1;
        const end = offset + row.clientWidth >= row.scrollWidth - 1;
        setEdges((current) => (current.start === start && current.end === end ? current : { start, end }));
    }, [row]);

    useEffect(() => {
        if (!row) return;
        const observer = new ResizeObserver(measure);
        observer.observe(row);
        return () => observer.disconnect();
    }, [row, measure]);

    const navigation =
        edges.start && edges.end ? null : (
            <>
                <ScrollButton row={row} direction={-1} disabled={edges.start} />
                <ScrollButton row={row} direction={1} disabled={edges.end} />
            </>
        );

    return (
        <Section
            title={title}
            href={href}
            seeAllLabel={seeAllLabel}
            id={id}
            className={className}
            actions={
                actions || navigation ? (
                    <>
                        {actions}
                        <span className={styles.nav}>{navigation}</span>
                    </>
                ) : undefined
            }
        >
            <StaggerContext value={stagger}>
                <div ref={setRow} className={clsx(styles.row, styles[itemWidth])} onScroll={measure}>
                    {children}
                </div>
            </StaggerContext>
        </Section>
    );
}

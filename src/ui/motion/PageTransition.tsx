import { m, type TargetAndTransition, type Variants } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';

const IN_PLACE_SECTIONS = new Set(['search', 'donate']);

const ENTER: TargetAndTransition = { opacity: [0, 1], y: [6, 0], transition: { duration: 0.18, ease: 'easeOut' } };
const VARIANTS: Variants = { even: ENTER, odd: ENTER };

const pageKey = (location: string) => {
    const section = location.split('/')[1] ?? '';
    return IN_PLACE_SECTIONS.has(section) ? section : location;
};

export function PageTransition({ children }: { children: ReactNode }) {
    const [location] = useLocation();
    const key = pageKey(location);
    const [page, setPage] = useState({ key, odd: false });
    if (page.key !== key) setPage({ key, odd: !page.odd });

    return (
        <m.div variants={VARIANTS} initial={false} animate={page.odd ? 'odd' : 'even'}>
            {children}
        </m.div>
    );
}

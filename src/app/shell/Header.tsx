import { ChevronLeft, ChevronRight, Menu, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { IconButton } from '@/ui/controls/IconButton';
import { useLayout } from '../layoutStore';
import { registerHost } from '../slotHosts';
import styles from './Header.module.css';
import { HeaderSearch } from './HeaderSearch';

const accountHostRef = registerHost('account');

export function Header() {
    const { t } = useTranslation();
    const setMobileNavOpen = useLayout((state) => state.setMobileNavOpen);
    const ref = useRef<HTMLElement>(null);
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const scroller = ref.current?.parentElement;
        if (!scroller) return;
        const update = () => setScrolled(scroller.scrollTop > 4);
        update();
        scroller.addEventListener('scroll', update, { passive: true });
        return () => scroller.removeEventListener('scroll', update);
    }, []);

    return (
        <header ref={ref} className={styles.header} data-scrolled={scrolled || undefined}>
            <IconButton
                label={t('shell.header.openMenu')}
                icon={<Menu />}
                className={styles.hamburger}
                onClick={() => setMobileNavOpen(true)}
            />
            <div className={styles.history}>
                <IconButton
                    label={t('shell.header.back')}
                    icon={<ChevronLeft className="rtl-mirror" />}
                    variant="outline"
                    size="sm"
                    round
                    onClick={() => window.history.back()}
                />
                <IconButton
                    label={t('shell.header.forward')}
                    icon={<ChevronRight className="rtl-mirror" />}
                    variant="outline"
                    size="sm"
                    round
                    onClick={() => window.history.forward()}
                />
            </div>
            <HeaderSearch />
            <div ref={accountHostRef} className={styles.accountHost} />
            <Link
                href="/account"
                className={styles.accountFallback}
                aria-label={t('shell.header.account')}
                title={t('shell.header.account')}
            >
                <User />
            </Link>
        </header>
    );
}

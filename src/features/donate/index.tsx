import { AnimatePresence, m } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams, useSearch } from 'wouter';
import { useDonations } from '@/stores/donations';
import { Button } from '@/ui';
import styles from './Donate.module.css';
import { DonateForm } from './DonateForm';
import { DonateIntro } from './DonateIntro';
import { DonationHistory } from './DonationHistory';
import { DonationView } from './DonationView';
import { createDraft, type Draft } from './draft';
import { Manage } from './Manage';
import { OtherWays } from './OtherWays';
import { ReminderForm } from './ReminderForm';
import { Result } from './Result';

const ID = /^[A-Za-z0-9]{8,40}$/;

type Screen = 'form' | 'gift' | 'manage' | `donation:${string}`;

export default function DonatePage() {
    const { t } = useTranslation();
    const [location, navigate] = useLocation();
    const search = useSearch();
    const { id = '', sub = '' } = useParams<{ id?: string; sub?: string }>();
    const [draft, setDraft] = useState(() => createDraft(search));
    const [giftSent, setGiftSent] = useState(false);

    useEffect(() => {
        const { loadGoal, loadHistory } = useDonations.getState();
        void loadGoal(true);
        void loadHistory();
    }, []);

    const reset = useCallback(() => {
        setGiftSent(false);
        navigate('/donate', { replace: true });
    }, [navigate]);

    const open = (next: string) => {
        setGiftSent(false);
        navigate(`/donate/${next}`, { replace: true });
    };

    const onGift = () => {
        setDraft((current) => ({ ...current, code: '', giftAmount: '' }));
        setGiftSent(true);
    };

    const managing = location.startsWith('/donate/manage');
    let screen: Screen = 'form';
    if (managing) screen = 'manage';
    else if (ID.test(id)) screen = `donation:${id}`;
    else if (giftSent) screen = 'gift';

    const patch = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }));

    return (
        <div className={styles.page}>
            <div className={styles.layout}>
                <DonateIntro />
                <section className={styles.panel} aria-label={t('account.donate.title')}>
                    <AnimatePresence mode="wait" initial={false}>
                        <m.div
                            key={screen}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.18, ease: 'easeOut' }}
                        >
                            {screen === 'form' && (
                                <DonateForm draft={draft} patch={patch} onDonation={open} onGift={onGift} />
                            )}
                            {screen === 'manage' && (
                                <Manage
                                    key={sub}
                                    sub={sub}
                                    token={new URLSearchParams(search).get('t') ?? ''}
                                    onDone={reset}
                                />
                            )}
                            {screen === 'gift' && (
                                <Result
                                    kind="done"
                                    title={t('account.donate.done.giftTitle')}
                                    detail={t('account.donate.done.giftDetail')}
                                >
                                    <ReminderForm method="card" />
                                    <Button fullWidth onClick={reset}>
                                        {t('account.donate.done.again')}
                                    </Button>
                                </Result>
                            )}
                            {screen.startsWith('donation:') && <DonationView id={id} onReset={reset} />}
                        </m.div>
                    </AnimatePresence>
                </section>
                <aside className={styles.aside}>
                    <DonationHistory current={id} onOpen={open} />
                    <OtherWays managing={managing} onManage={() => open('manage')} />
                </aside>
            </div>
        </div>
    );
}

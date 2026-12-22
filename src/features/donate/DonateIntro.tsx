import type { CSSProperties } from 'react';
import clsx from 'clsx';
import { Trans, useTranslation } from 'react-i18next';
import { goalPercent, recurringPercent, uniqueSupporters } from '@/engine/donations/format';
import { formatList, formatNumber } from '@/i18n/format';
import { useDonations } from '@/stores/donations';
import { Avatar } from '@/ui';
import styles from './Donate.module.css';

const MAX_FACES = 5;

const formatUsd = (value: number) => formatNumber(Number(value), { style: 'currency', currency: 'USD' });

const formatPercent = (percent: number) => {
    const digits = percent < 10 ? 1 : 0;
    return formatNumber(percent / 100, {
        style: 'percent',
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
};

function SupporterStack() {
    const supporters = useDonations((state) => state.goal?.supporters);
    const people = uniqueSupporters(supporters);
    if (!people.length) return null;
    const names = people.slice(0, 3).map((person) => person.name);
    const rest = people.length - names.length;
    return (
        <div className={styles.supporters}>
            <span className={styles.faces}>
                {people.slice(0, MAX_FACES).map((person) => (
                    <Avatar key={person.id || person.name} src={person.avatar} name={person.name} size="sm" />
                ))}
            </span>
            <span className={styles.thanks}>
                <Trans
                    i18nKey={rest > 0 ? 'account.donate.thanksMore' : 'account.donate.thanks'}
                    values={{ names: formatList(names, { type: 'unit' }), count: rest }}
                    components={{ b: <b /> }}
                />
            </span>
        </div>
    );
}

function Goal() {
    const { t } = useTranslation();
    const goal = useDonations((state) => state.goal);
    const percent = goal ? goalPercent(goal) : 0;
    const recurring = goal ? recurringPercent(goal) : 0;
    const count = goal ? Number(goal.count) || 0 : 0;
    return (
        <section className={styles.goal} aria-label={t('account.donate.goal')}>
            <div className={styles.goalHead}>
                <p className={styles.raised}>
                    {formatUsd(goal?.raised ?? 0)}
                    <span className={styles.of}>
                        {t('account.donate.raisedOf', { goal: goal ? formatUsd(goal.goal) : '—' })}
                    </span>
                </p>
                <span className={styles.percent}>{formatPercent(percent)}</span>
            </div>
            <div
                className={styles.bar}
                role="meter"
                aria-label={t('account.donate.progress')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
            >
                <span
                    className={clsx(styles.fill, styles.oneTime)}
                    style={{ '--fill': `${Math.max(percent, 1)}%` } as CSSProperties}
                />
                {recurring > 0 && (
                    <span className={styles.fill} style={{ '--fill': `${recurring}%` } as CSSProperties} />
                )}
            </div>
            <p className={styles.goalMeta}>
                {count ? t('account.donate.count', { count }) : t('account.donate.none')}
                {goal?.recurring ? ` · ${t('account.donate.recurring', { amount: formatUsd(goal.recurring) })}` : null}
            </p>
            <SupporterStack />
        </section>
    );
}

export function DonateIntro() {
    const { t } = useTranslation();
    return (
        <header className={styles.intro}>
            <h1 className={styles.title}>{t('account.donate.title')}</h1>
            <p className={styles.lede}>{t('account.donate.lede')}</p>
            <Goal />
        </header>
    );
}

import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { cleanAmount } from '@/engine/donations/format';
import type { GiftBrand } from '@/engine/donations/types';
import type { MessageKey } from '@/i18n/keys';
import { Field, Input, Tabs, Textarea } from '@/ui';
import type { Draft, PatchDraft } from './draft';
import styles from './Donate.module.css';

type GuideKey = Extract<MessageKey, `account.donate.gift.${string}`>;

const RAZER = 'https://www.razer.com/gift-cards';
const APPLE = 'https://www.amazon.com/Apple-Gift-Card-accessories-Delivery/dp/B08F3C99KN/';

interface Guide {
    steps: GuideKey[];
    href?: string;
    shots: { src: string; width: number; height: number }[];
}

const GUIDES: Record<GiftBrand, Guide> = {
    razer: {
        href: RAZER,
        steps: ['account.donate.gift.razer1', 'account.donate.gift.razer2', 'account.donate.gift.razer3'],
        shots: [
            { src: '/images/donate/razer-1.webp', width: 1400, height: 756 },
            { src: '/images/donate/razer-2.webp', width: 1400, height: 699 },
        ],
    },
    apple: {
        href: APPLE,
        steps: ['account.donate.gift.apple1', 'account.donate.gift.apple2', 'account.donate.gift.apple3'],
        shots: [{ src: '/images/donate/apple-1.webp', width: 1098, height: 794 }],
    },
    other: { steps: ['account.donate.gift.other1', 'account.donate.gift.other2'], shots: [] },
};

export interface GiftErrors {
    otherBrand?: string;
    code?: string;
    giftAmount?: string;
}

function GuideLink({ href, children }: { href?: string; children?: ReactNode }) {
    return (
        <a className={styles.link} href={href} target="_blank" rel="noreferrer">
            {children}
        </a>
    );
}

function GuideSteps({ brand }: { brand: GiftBrand }) {
    const { t } = useTranslation();
    const guide = GUIDES[brand];
    return (
        <div className={styles.guide}>
            <ol className={styles.guideSteps}>
                {guide.steps.map((step) => (
                    <li key={step}>
                        <Trans
                            i18nKey={step as 'account.donate.gift.razer1'}
                            components={{ b: <b />, a: <GuideLink href={guide.href} /> }}
                        />
                    </li>
                ))}
            </ol>
            {guide.shots.length > 0 && (
                <Collapsible.Root>
                    <Collapsible.Trigger className={styles.disclosure}>
                        {t('account.donate.gift.pictures')}
                        <ChevronDown aria-hidden="true" />
                    </Collapsible.Trigger>
                    <Collapsible.Panel className={styles.collapse}>
                        <div className={styles.shots}>
                            {guide.shots.map((shot) => (
                                <img key={shot.src} {...shot} alt="" loading="lazy" decoding="async" />
                            ))}
                        </div>
                    </Collapsible.Panel>
                </Collapsible.Root>
            )}
        </div>
    );
}

export function GiftFields({ draft, patch, errors }: { draft: Draft; patch: PatchDraft; errors: GiftErrors }) {
    const { t } = useTranslation();
    const id = useId();
    const { brand } = draft;
    const codeLabel = brand === 'apple' ? t('account.donate.gift.link') : t('account.donate.gift.code');
    return (
        <div className={styles.stack}>
            <Tabs<GiftBrand>
                items={[
                    { value: 'razer', label: 'Razer' },
                    { value: 'apple', label: 'Apple' },
                    { value: 'other', label: t('account.donate.gift.other') },
                ]}
                value={brand}
                onChange={(next) => patch({ brand: next })}
                label={t('account.donate.gift.type')}
                variant="pill"
                className={styles.segments}
            />
            <GuideSteps key={brand} brand={brand} />
            {brand === 'other' && (
                <Field label={t('account.donate.gift.which')} htmlFor={`${id}-other`} error={errors.otherBrand}>
                    <Input
                        id={`${id}-other`}
                        placeholder={t('account.donate.gift.whichExample')}
                        autoComplete="off"
                        maxLength={60}
                        value={draft.otherBrand}
                        invalid={Boolean(errors.otherBrand)}
                        onChange={(event) => patch({ otherBrand: event.target.value })}
                    />
                </Field>
            )}
            <Field
                label={codeLabel}
                htmlFor={`${id}-code`}
                error={errors.code}
                hint={brand === 'apple' ? undefined : t('account.donate.gift.codeHint')}
            >
                <Textarea
                    id={`${id}-code`}
                    className={styles.code}
                    rows={2}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={500}
                    value={draft.code}
                    invalid={Boolean(errors.code)}
                    onChange={(event) => patch({ code: event.target.value })}
                />
            </Field>
            <Field label={t('account.donate.gift.amount')} htmlFor={`${id}-amount`} error={errors.giftAmount}>
                <Input
                    id={`${id}-amount`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="20"
                    end={<span className={styles.unit}>{'USD'}</span>}
                    value={draft.giftAmount}
                    invalid={Boolean(errors.giftAmount)}
                    onChange={(event) => patch({ giftAmount: cleanAmount(event.target.value) })}
                />
            </Field>
        </div>
    );
}

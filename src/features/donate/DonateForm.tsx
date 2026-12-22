import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { isDesktop, openExternal } from '@/engine/desktop';
import { createCardDonation, createCryptoDonation, sendGiftCard } from '@/engine/donations/api';
import { formatMoney, parseAmount, quoteCoin } from '@/engine/donations/format';
import { isSettled } from '@/engine/donations/status';
import { preloadStripe } from '@/engine/donations/stripe';
import type { Donation } from '@/engine/donations/types';
import { errorMessage } from '@/lib/error';
import { useDonations } from '@/stores/donations';
import { Button, Field, Input, Tabs } from '@/ui';
import { AmountPicker } from './AmountPicker';
import { CoinPicker } from './CoinPicker';
import {
    draftNote,
    isEmail,
    isMonthlyDraft,
    MAX_EUR,
    MIN_EUR,
    type Draft,
    type PatchDraft,
    type PayMethod,
} from './draft';
import { Extras } from './Extras';
import { GiftFields, type GiftErrors } from './GiftFields';
import styles from './Donate.module.css';

const SITE = 'https://monochrome.st/donate';

interface Errors extends GiftErrors {
    amount?: string;
    email?: string;
}

interface DonateFormProps {
    draft: Draft;
    patch: PatchDraft;
    onDonation: (id: string) => void;
    onGift: () => void;
}

const reusable = new Map<string, string>();

const resume = (key: string): Donation | null => {
    const donation = useDonations.getState().donations[reusable.get(key) ?? ''];
    if (!donation?.expires || isSettled(donation)) return null;
    return Date.parse(donation.expires) - Date.now() > 5 * 60_000 ? donation : null;
};

export function DonateForm({ draft, patch, onDonation, onGift }: DonateFormProps) {
    const { t } = useTranslation();
    const id = useId();
    const [errors, setErrors] = useState<Errors>({});
    const [failure, setFailure] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const { method } = draft;
    const monthly = isMonthlyDraft(draft);
    const external = method === 'card' && isDesktop();

    const change: PatchDraft = (next) => {
        setErrors((current) =>
            Object.fromEntries(Object.entries(current).filter(([field]) => !(field in next) && !('method' in next)))
        );
        setFailure(null);
        patch(next);
    };

    const validate = (): Errors => {
        if (method === 'gift')
            return {
                ...(draft.brand === 'other' &&
                    !draft.otherBrand.trim() && { otherBrand: t('account.donate.gift.whichRequired') }),
                ...(!draft.code.trim() && { code: t('account.donate.gift.codeRequired') }),
                ...(!parseAmount(draft.giftAmount) && { giftAmount: t('account.donate.gift.amountRequired') }),
            };
        const amount = parseAmount(draft.amount);
        return {
            ...((amount < MIN_EUR || amount > MAX_EUR) && {
                amount: t('account.donate.amount.invalid', { min: formatMoney(MIN_EUR), max: formatMoney(MAX_EUR) }),
            }),
            ...(method === 'card' &&
                !external &&
                !isEmail(draft.email) && { email: t('account.donate.email.invalid') }),
        };
    };

    const send = async () => {
        const credit = { message: draftNote(draft), discord: draft.member?.id ?? '' };
        const eur = parseAmount(draft.amount);
        if (method === 'gift') {
            await sendGiftCard({
                brand: draft.brand,
                other: draft.brand === 'other' ? draft.otherBrand.trim() : '',
                code: draft.code.trim(),
                amount: draft.giftAmount,
                name: draft.name.trim(),
                message: draft.message.trim(),
                discord: credit.discord,
                credit: Boolean(draft.member),
            });
            return onGift();
        }
        const { coins, eurUsd, add } = useDonations.getState();
        const coin = coins?.find((entry) => entry.code === draft.coin) ?? coins?.[0];
        if (method === 'crypto' && !coin) return;
        const request =
            method === 'crypto' && coin
                ? { ...credit, coin: coin.code }
                : { ...credit, amount: eur, monthly, email: draft.email.trim() };
        const wanted = method === 'crypto' && coin ? quoteCoin(coin, eur, eurUsd).amount : 0;
        const key = JSON.stringify([request, wanted]);
        const existing = resume(key);
        if (existing) return onDonation(existing.id);
        if ('coin' in request) {
            const donation = await createCryptoDonation(request);
            add({ ...donation, send: Math.max(wanted, donation.payAmount) });
            reusable.set(key, donation.id);
            return onDonation(donation.id);
        }
        const donation = await createCardDonation(request);
        add(donation);
        reusable.set(key, donation.id);
        onDonation(donation.id);
    };

    const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const found = validate();
        setErrors(found);
        setFailure(null);
        if (Object.keys(found).length) {
            requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
            return;
        }
        if (external) {
            const every = monthly ? 'month' : 'once';
            return openExternal(`${SITE}?method=card&amount=${parseAmount(draft.amount)}&every=${every}`);
        }
        setBusy(true);
        try {
            await send();
        } catch (error) {
            setFailure(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const submitLabel = {
        card: external ? t('account.donate.submit.browser') : t('account.donate.submit.card'),
        crypto: t('account.donate.submit.crypto'),
        gift: t('account.donate.submit.gift'),
    }[method];

    return (
        <form className={styles.form} noValidate onSubmit={(event) => void onSubmit(event)}>
            <Tabs<PayMethod>
                items={[
                    { value: 'card', label: t('account.donate.methods.card') },
                    { value: 'crypto', label: t('account.donate.methods.crypto') },
                    { value: 'gift', label: t('account.donate.methods.gift') },
                ]}
                value={method}
                onChange={(next) => change({ method: next })}
                label={t('account.donate.methods.label')}
                className={styles.methods}
            />
            {method === 'gift' ? (
                <GiftFields draft={draft} patch={change} errors={errors} />
            ) : (
                <AmountPicker draft={draft} patch={change} error={errors.amount} />
            )}
            {method === 'crypto' && <CoinPicker draft={draft} patch={change} />}
            {method === 'card' && !external && (
                <Field
                    label={t('account.donate.email.label')}
                    htmlFor={`${id}-email`}
                    error={errors.email}
                    hint={monthly ? t('account.donate.email.hintMonthly') : t('account.donate.email.hint')}
                >
                    <Input
                        id={`${id}-email`}
                        type="email"
                        autoComplete="email"
                        maxLength={254}
                        value={draft.email}
                        invalid={Boolean(errors.email)}
                        onFocus={preloadStripe}
                        onChange={(event) => change({ email: event.target.value })}
                    />
                </Field>
            )}
            {!external && <Extras draft={draft} patch={change} />}
            {failure && (
                <p className={styles.error} role="alert">
                    {failure}
                </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
                {submitLabel}
            </Button>
            {external && <p className={styles.fine}>{t('account.donate.submit.browserHint')}</p>}
        </form>
    );
}

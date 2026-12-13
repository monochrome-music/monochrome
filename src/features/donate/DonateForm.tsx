import { useId, useState, type FormEvent } from 'react';
import { formatCrypto, formatUsd } from '@/engine/donations/format';
import type { Coin } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import { Button, Field, Input, Textarea } from '@/ui';
import { CoinPicker } from './CoinPicker';
import styles from './Crypto.module.css';

function OptionalLabel({ text }: { text: string }) {
    return (
        <>
            {text} <em className={styles.optional}>optional</em>
        </>
    );
}

function MinAmount({ coin }: { coin: Coin }) {
    return (
        <p className={styles.min}>
            Send at least{' '}
            <b>
                {formatCrypto(coin.min)} {coin.code.toUpperCase()}
            </b>
            {coin.minUsd ? ` (≈ ${formatUsd(coin.minUsd)})` : ''}
        </p>
    );
}

function CoinField({ coin }: { coin: Coin | undefined }) {
    const coins = useDonations((state) => state.coins);
    const coinsError = useDonations((state) => state.coinsError);
    const code = useDonations((state) => state.coin);
    const selectCoin = useDonations((state) => state.selectCoin);
    const labelId = useId();
    return (
        <div className={styles.field}>
            <span className={styles.label} id={labelId}>
                Coin
            </span>
            <CoinPicker coins={coins} value={code} error={coinsError} labelId={labelId} onChange={selectCoin} />
            {coin && <MinAmount coin={coin} />}
        </div>
    );
}

export function DonateForm() {
    const coin = useDonations((state) => state.coins?.find((entry) => entry.code === state.coin));
    const coinsError = useDonations((state) => state.coinsError);
    const creating = useDonations((state) => state.creating);
    const formError = useDonations((state) => state.formError);
    const submit = useDonations((state) => state.submit);
    const [message, setMessage] = useState('');
    const [discord, setDiscord] = useState('');
    const messageId = useId();
    const discordId = useId();
    const error = formError ?? coinsError;

    const onSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void submit({ message, discord });
    };

    return (
        <form className={styles.form} noValidate onSubmit={onSubmit}>
            <CoinField coin={coin} />
            <Field label={<OptionalLabel text="Message" />} htmlFor={messageId}>
                <Textarea
                    id={messageId}
                    maxLength={500}
                    rows={2}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                />
            </Field>
            <Field
                label={<OptionalLabel text="Discord username or ID" />}
                htmlFor={discordId}
                hint="Adds you to the supporters list and gives you the Donor role."
            >
                <Input
                    id={discordId}
                    maxLength={64}
                    autoComplete="off"
                    value={discord}
                    onChange={(event) => setDiscord(event.target.value)}
                />
            </Field>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={creating} disabled={!coin}>
                {creating ? 'Creating payment…' : 'Continue'}
            </Button>
        </form>
    );
}

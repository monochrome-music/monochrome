import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { coinTicker, formatCrypto, parseAmount, quoteCoin } from '@/engine/donations/format';
import type { Coin } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import { Button, Skeleton } from '@/ui';
import { CoinIcon } from './CoinIcon';
import picker from './CoinPicker.module.css';
import type { Draft, PatchDraft } from './draft';
import styles from './Donate.module.css';

function CoinLabel({ coin }: { coin: Coin }) {
    return (
        <>
            <CoinIcon code={coin.code} />
            <span className={picker.coinName}>{coin.name}</span>
            <span className={picker.coinTicker}>{coinTicker(coin.code)}</span>
        </>
    );
}

export function CoinPicker({ draft, patch }: { draft: Draft; patch: PatchDraft }) {
    const { t } = useTranslation();
    const coins = useDonations((state) => state.coins);
    const eurUsd = useDonations((state) => state.eurUsd);
    const error = useDonations((state) => state.coinsError);
    const loadCoins = useDonations((state) => state.loadCoins);

    useEffect(() => void loadCoins(), [loadCoins]);

    if (error)
        return (
            <div className={styles.notice} role="alert">
                <p>{error}</p>
                <Button size="sm" onClick={() => void loadCoins()}>
                    {t('account.donate.retry')}
                </Button>
            </div>
        );
    const coin = coins?.find((entry) => entry.code === draft.coin) ?? coins?.[0];
    if (!coins || !coin) return <Skeleton height="var(--size-lg)" />;

    const quote = quoteCoin(coin, parseAmount(draft.amount), eurUsd);
    const amount = `${formatCrypto(quote.amount)} ${coinTicker(coin.code)}`;
    return (
        <div className={styles.field}>
            <Select.Root value={coin.code} onValueChange={(code) => code && patch({ coin: code })}>
                <Select.Trigger className={picker.pickerButton} aria-label={t('account.donate.coin.label')}>
                    <span className={picker.pickerValue}>
                        <CoinLabel coin={coin} />
                    </span>
                    <Select.Icon className={picker.chevron}>
                        <ChevronDown />
                    </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                    <Select.Positioner className={picker.positioner} sideOffset={4} alignItemWithTrigger={false}>
                        <Select.Popup className={picker.coinList}>
                            {coins.map((entry, i) => (
                                <Select.Item
                                    key={entry.code}
                                    value={entry.code}
                                    className={picker.coinOption}
                                    style={{ '--i': Math.min(i, 8) } as CSSProperties}
                                >
                                    <Select.ItemText className={picker.itemText}>
                                        <CoinLabel coin={entry} />
                                    </Select.ItemText>
                                    <Select.ItemIndicator className={picker.check}>
                                        <Check />
                                    </Select.ItemIndicator>
                                </Select.Item>
                            ))}
                        </Select.Popup>
                    </Select.Positioner>
                </Select.Portal>
            </Select.Root>
            <p className={styles.hint} aria-live="polite">
                {quote.raised
                    ? t('account.donate.coin.raised', { amount, coin: coin.name })
                    : t('account.donate.coin.quote', { amount })}
            </p>
        </div>
    );
}

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { use, type CSSProperties } from 'react';
import type { Coin } from '@/engine/donations/types';
import { PortalContext } from '@/ui/overlay/portalContext';
import { CoinLabel } from './CoinLabel';
import styles from './CoinPicker.module.css';

interface CoinPickerProps {
    coins: Coin[] | null;
    value: string | null;
    error: string | null;
    labelId: string;
    onChange: (code: string) => void;
}

const SWAP = { duration: 0.22, ease: [0.23, 1, 0.32, 1] } as const;

function Current({ coin, error }: { coin: Coin | undefined; error: string | null }) {
    return (
        <span className={styles.pickerCurrent}>
            <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                    key={coin?.code ?? (error ? 'error' : 'loading')}
                    className={styles.pickerValue}
                    initial={{ opacity: 0, y: 10, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -10, filter: 'blur(2px)' }}
                    transition={SWAP}
                >
                    {coin ? <CoinLabel coin={coin} /> : error ? 'Unavailable' : 'Loading coins…'}
                </m.span>
            </AnimatePresence>
        </span>
    );
}

export function CoinPicker({ coins, value, error, labelId, onChange }: CoinPickerProps) {
    const root = use(PortalContext);
    const selected = coins?.find((coin) => coin.code === value);

    return (
        <Select.Root
            value={value}
            onValueChange={(code) => {
                if (code) onChange(code);
            }}
            disabled={!selected}
        >
            <Select.Trigger className={styles.pickerButton} aria-labelledby={labelId}>
                <Current coin={selected} error={error} />
                <Select.Icon className={styles.chevron}>
                    <ChevronDown aria-hidden="true" />
                </Select.Icon>
            </Select.Trigger>
            <Select.Portal container={root ?? undefined}>
                <Select.Positioner className={styles.positioner} sideOffset={6} alignItemWithTrigger={false}>
                    <Select.Popup className={styles.coinList} aria-labelledby={labelId}>
                        <Select.List>
                            {coins?.map((coin, index) => (
                                <Select.Item
                                    key={coin.code}
                                    value={coin.code}
                                    className={styles.coinOption}
                                    style={{ '--i': Math.min(index, 12) } as CSSProperties}
                                >
                                    <Select.ItemText className={styles.itemText}>
                                        <CoinLabel coin={coin} />
                                    </Select.ItemText>
                                    <Select.ItemIndicator className={styles.check}>
                                        <Check aria-hidden="true" />
                                    </Select.ItemIndicator>
                                </Select.Item>
                            ))}
                        </Select.List>
                    </Select.Popup>
                </Select.Positioner>
            </Select.Portal>
        </Select.Root>
    );
}

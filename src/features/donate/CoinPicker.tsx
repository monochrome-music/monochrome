import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Coin } from '@/engine/donations/types';
import { CoinLabel } from './CoinLabel';
import styles from './CoinPicker.module.css';

interface CoinPickerProps {
    coins: Coin[] | null;
    value: string | null;
    error: string | null;
    labelId: string;
    onChange: (code: string) => void;
}

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

interface CoinListProps {
    coins: Coin[];
    value: string | null;
    labelId: string;
    onPick: (code: string) => void;
}

function CoinList({ coins, value, labelId, onPick }: CoinListProps) {
    return (
        <ul className={styles.coinList} role="listbox" aria-labelledby={labelId}>
            {coins.map((coin) => (
                <li
                    key={coin.code}
                    role="option"
                    tabIndex={-1}
                    data-coin={coin.code}
                    aria-selected={coin.code === value}
                    className={styles.coinOption}
                    onClick={() => onPick(coin.code)}
                >
                    <CoinLabel coin={coin} />
                </li>
            ))}
        </ul>
    );
}

export function CoinPicker({ coins, value, error, labelId, onChange }: CoinPickerProps) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const selected = coins?.find((coin) => coin.code === value);

    const options = () => [...(root.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];

    useEffect(() => {
        if (!open) return;
        const current = root.current?.querySelector<HTMLElement>('[aria-selected="true"]');
        current?.scrollIntoView({ block: 'nearest' });
        current?.focus();
        const close = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, [open]);

    const pick = (code: string) => {
        onChange(code);
        setOpen(false);
        button.current?.focus();
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape' && open) {
            event.stopPropagation();
            setOpen(false);
            button.current?.focus();
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        if (!open) return setOpen(true);
        const list = options();
        const at = list.indexOf(document.activeElement as HTMLElement);
        const move = MOVES[event.key];
        if (move === undefined) {
            const code = list[at]?.dataset.coin;
            if (code) pick(code);
            return;
        }
        list[Math.max(0, Math.min(list.length - 1, at + move))]?.focus();
    };

    return (
        <div ref={root} className={styles.picker} onKeyDown={onKeyDown}>
            <button
                ref={button}
                type="button"
                className={styles.pickerButton}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-labelledby={labelId}
                disabled={!selected}
                onClick={() => setOpen(!open)}
            >
                <span className={styles.pickerCurrent}>
                    {selected ? <CoinLabel coin={selected} /> : error ? 'Unavailable' : 'Loading coins…'}
                </span>
                <ChevronDown className={styles.chevron} aria-hidden="true" />
            </button>
            {open && coins && <CoinList coins={coins} value={value} labelId={labelId} onPick={pick} />}
        </div>
    );
}

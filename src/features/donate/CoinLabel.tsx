import { coinTicker } from '@/engine/donations/format';
import type { Coin } from '@/engine/donations/types';
import { CoinIcon } from './CoinIcon';
import styles from './CoinPicker.module.css';

export function CoinLabel({ coin }: { coin: Coin }) {
    return (
        <>
            <CoinIcon code={coin.code} />
            <span className={styles.coinName}>{coin.name}</span>
            <span className={styles.coinTicker}>{coinTicker(coin.code)}</span>
        </>
    );
}

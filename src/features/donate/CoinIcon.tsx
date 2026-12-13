import { coinIcon, networkIcon } from '@/engine/donations/format';
import styles from './CoinPicker.module.css';

export function CoinIcon({ code }: { code: string }) {
    const network = networkIcon(code);
    return (
        <span className={styles.coinIcon}>
            <img src={coinIcon(code)} alt="" />
            {network && <img className={styles.coinNetwork} src={network} alt="" />}
        </span>
    );
}

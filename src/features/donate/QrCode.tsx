import { useMemo } from 'react';
import { qrMatrix, qrPath } from '@/lib/qr';
import styles from './Donate.module.css';

const QUIET = 3;

export function QrCode({ value, label }: { value: string; label: string }) {
    const { path, size } = useMemo(() => {
        const matrix = qrMatrix(value);
        return { path: qrPath(matrix), size: matrix.length };
    }, [value]);
    const box = size + QUIET * 2;
    return (
        <svg className={styles.qr} viewBox={`${-QUIET} ${-QUIET} ${box} ${box}`} role="img" aria-label={label}>
            <path d={path} shapeRendering="crispEdges" />
        </svg>
    );
}

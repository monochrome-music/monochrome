import clsx from 'clsx';
import type { CSSProperties, ReactNode } from 'react';
import styles from './Slider.module.css';
import { useSliderInput } from './useSliderInput';

interface SliderProps {
    value: number;
    min?: number;
    max?: number;
    step?: number;
    label: string;
    onChange?: (value: number) => void;
    onCommit?: (value: number) => void;
    formatValue?: (value: number) => string;
    showTooltip?: boolean;
    size?: 'sm' | 'md';
    disabled?: boolean;
    backdrop?: ReactNode;
    className?: string;
}

export function Slider({
    value,
    min = 0,
    max = 1,
    step,
    label,
    onChange,
    onCommit,
    formatValue,
    showTooltip = formatValue !== undefined,
    size = 'md',
    disabled = false,
    backdrop,
    className,
}: SliderProps) {
    const { trackRef, range, shown, tipValue, scrubbing, handlers } = useSliderInput({
        value,
        min,
        max,
        step,
        disabled,
        onChange,
        onCommit,
    });
    const style = {
        '--value': `${((shown - min) / range) * 100}%`,
        '--hover': `${(((tipValue ?? min) - min) / range) * 100}%`,
    } as CSSProperties;

    return (
        <div
            className={clsx(styles.slider, styles[size], className)}
            style={style}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={shown}
            aria-valuetext={formatValue?.(shown)}
            aria-disabled={disabled || undefined}
            data-scrubbing={scrubbing || undefined}
            data-backdrop={backdrop ? true : undefined}
            {...handlers}
        >
            {backdrop && <div className={styles.backdrop}>{backdrop}</div>}
            <div ref={trackRef} className={styles.track}>
                <div className={styles.hover} />
                <div className={styles.fill} />
                <div className={styles.thumb} />
            </div>
            {showTooltip && formatValue && tipValue !== null && (
                <div className={styles.tooltip} aria-hidden="true">
                    {formatValue(tipValue)}
                </div>
            )}
        </div>
    );
}

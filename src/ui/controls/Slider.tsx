import { Slider as BaseSlider } from '@base-ui/react/slider';
import clsx from 'clsx';
import { useState, type CSSProperties, type ReactNode } from 'react';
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
    loading?: boolean;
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
    loading = false,
    className,
}: SliderProps) {
    const { trackRef, range, shown, tipValue, scrubbing, rootProps, controlProps, thumbProps } = useSliderInput({
        value,
        min,
        max,
        step,
        onChange,
        onCommit,
    });
    const style = {
        '--value': `${((shown - min) / range) * 100}%`,
        '--hover': `${(((tipValue ?? min) - min) / range) * 100}%`,
    } as CSSProperties;
    const [pointer, setPointer] = useState(false);

    return (
        <BaseSlider.Root
            {...rootProps}
            disabled={disabled}
            className={clsx(styles.slider, styles[size], className)}
            style={style}
            data-slider=""
            data-scrubbing={scrubbing || undefined}
            data-backdrop={backdrop ? true : undefined}
            data-loading={loading || undefined}
            data-pointer={pointer || undefined}
            onPointerDownCapture={() => setPointer(true)}
            onKeyDownCapture={() => setPointer(false)}
        >
            {backdrop && <div className={styles.backdrop}>{backdrop}</div>}
            <BaseSlider.Control className={styles.control} {...controlProps}>
                <BaseSlider.Track ref={trackRef} className={styles.track}>
                    <div className={styles.hover} />
                    {loading && <div className={styles.loader} aria-hidden="true" />}
                    <BaseSlider.Indicator className={styles.fill} />
                    <BaseSlider.Thumb
                        className={styles.thumb}
                        aria-label={label}
                        aria-valuetext={formatValue?.(shown)}
                        {...thumbProps}
                    />
                </BaseSlider.Track>
            </BaseSlider.Control>
            {showTooltip && formatValue && tipValue !== null && (
                <div className={styles.tooltip} aria-hidden="true">
                    {formatValue(tipValue)}
                </div>
            )}
        </BaseSlider.Root>
    );
}

import { RotateCcw } from 'lucide-react';
import { resetSettingValue, useSettingState } from '@/stores/settings';
import { IconButton, Input, Slider } from '@/ui';
import { multiplier } from '../format';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

export function PlaybackSpeedRow() {
    const [speed, setSpeed] = useSettingState('playbackSpeed');
    return (
        <SettingRow label="Playback Speed" description="Playback rate (0.01x–100x)" wide>
            <Slider
                className={styles.slider}
                label="Playback Speed"
                value={speed}
                min={0.25}
                max={4}
                step={0.05}
                formatValue={multiplier}
                onCommit={setSpeed}
            />
            <Input
                type="number"
                wrapperClassName={styles.number}
                aria-label="Playback speed value"
                min={0.01}
                max={100}
                step={0.01}
                value={speed}
                onChange={(event) => {
                    const next = event.target.valueAsNumber;
                    if (Number.isFinite(next) && next > 0) setSpeed(next);
                }}
            />
            <IconButton
                label="Reset Playback Speed"
                icon={<RotateCcw />}
                size="sm"
                onClick={() => resetSettingValue('playbackSpeed')}
            />
        </SettingRow>
    );
}

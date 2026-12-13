import { FileUp } from 'lucide-react';
import type { TargetCurve } from '@/engine/audio/autoeq-data';
import { Field, IconButton, Select, Slider } from '@/ui';
import styles from './Eq.module.css';
import { NumberSelectField } from './NumberSelectField';
import { importTarget } from './speakerActions';
import { useSpeakerEq } from './speakerStore';

const BAND_COUNTS = [5, 10, 15].map((n) => ({ value: String(n), label: String(n) }));
const hz = (value: number) => `${value} Hz`;

export function SpeakerOptions({ targets }: { targets: readonly TargetCurve[] }) {
    const { channels, active, bandCount, bassCutoff, roomLimit, customTarget, patchChannel, setOptions } =
        useSpeakerEq();
    const options = [...targets, ...(customTarget ? [customTarget] : [])].map((curve) => ({
        value: curve.id,
        label: curve.label,
    }));

    return (
        <div className={styles.toolbar}>
            <Field label="Target" htmlFor="speaker-target">
                <div className={styles.inline}>
                    <Select
                        id="speaker-target"
                        options={options}
                        value={channels[active].targetId}
                        onValueChange={(targetId) => patchChannel(active, { targetId })}
                    />
                    <IconButton
                        label="Import target curve"
                        icon={<FileUp />}
                        size="sm"
                        onClick={() => void importTarget()}
                    />
                </div>
            </Field>
            <NumberSelectField
                id="speaker-bands"
                label="Bands"
                options={BAND_COUNTS}
                value={bandCount}
                onChange={(count) => setOptions({ bandCount: count })}
            />
            <div className={styles.grow}>
                <span className={styles.meta}>Bass Limit · {hz(bassCutoff)}</span>
                <Slider
                    label="Bass Limit"
                    value={bassCutoff}
                    min={20}
                    max={100}
                    step={5}
                    formatValue={hz}
                    onChange={(value) => setOptions({ bassCutoff: value })}
                />
            </div>
            <div className={styles.grow}>
                <span className={styles.meta}>Room Limit · {hz(roomLimit)}</span>
                <Slider
                    label="Room Limit"
                    value={roomLimit}
                    min={100}
                    max={1000}
                    step={10}
                    formatValue={hz}
                    onChange={(value) => setOptions({ roomLimit: value })}
                />
            </div>
        </div>
    );
}

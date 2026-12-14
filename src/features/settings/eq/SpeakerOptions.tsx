import { FileUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TargetCurve } from '@/engine/audio/autoeq-data';
import { formatNumber } from '@/i18n/format';
import { Field, IconButton, Select, Slider } from '@/ui';
import { hertz } from '../format';
import styles from './Eq.module.css';
import { NumberSelectField } from './NumberSelectField';
import { importTarget } from './speakerActions';
import { useSpeakerEq } from './speakerStore';

const BAND_COUNTS = [5, 10, 15];

export function SpeakerOptions({ targets }: { targets: readonly TargetCurve[] }) {
    const { t } = useTranslation();
    const { channels, active, bandCount, bassCutoff, roomLimit, customTarget, patchChannel, setOptions } =
        useSpeakerEq();
    const options = [...targets, ...(customTarget ? [customTarget] : [])].map((curve) => ({
        value: curve.id,
        label: curve.label,
    }));

    return (
        <div className={styles.toolbar}>
            <Field label={t('settings.eq.target')} htmlFor="speaker-target">
                <div className={styles.inline}>
                    <Select
                        id="speaker-target"
                        options={options}
                        value={channels[active].targetId}
                        onValueChange={(targetId) => patchChannel(active, { targetId })}
                    />
                    <IconButton
                        label={t('settings.eq.speaker.importTarget')}
                        icon={<FileUp />}
                        size="sm"
                        onClick={() => void importTarget()}
                    />
                </div>
            </Field>
            <NumberSelectField
                id="speaker-bands"
                label={t('settings.eq.graphic.bands')}
                options={BAND_COUNTS.map((n) => ({ value: String(n), label: formatNumber(n) }))}
                value={bandCount}
                onChange={(count) => setOptions({ bandCount: count })}
            />
            <div className={styles.grow}>
                <span className={styles.meta}>
                    {t('settings.eq.speaker.limitValue', {
                        label: t('settings.eq.speaker.bassLimit'),
                        value: hertz(bassCutoff),
                    })}
                </span>
                <Slider
                    label={t('settings.eq.speaker.bassLimit')}
                    value={bassCutoff}
                    min={20}
                    max={100}
                    step={5}
                    formatValue={hertz}
                    onChange={(value) => setOptions({ bassCutoff: value })}
                />
            </div>
            <div className={styles.grow}>
                <span className={styles.meta}>
                    {t('settings.eq.speaker.limitValue', {
                        label: t('settings.eq.speaker.roomLimit'),
                        value: hertz(roomLimit),
                    })}
                </span>
                <Slider
                    label={t('settings.eq.speaker.roomLimit')}
                    value={roomLimit}
                    min={100}
                    max={1000}
                    step={10}
                    formatValue={hertz}
                    onChange={(value) => setOptions({ roomLimit: value })}
                />
            </div>
        </div>
    );
}

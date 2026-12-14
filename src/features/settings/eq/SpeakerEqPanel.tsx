import { Download, FileUp, Mic, Upload, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EqBand } from '@/engine/audio/biquad';
import { SPEAKER_CONFIGS, SPEAKER_SAMPLE_RATE, isSpeakerConfig } from '@/engine/audio/speaker-eq';
import type { MessageKey } from '@/i18n/keys';
import { Button, Field, IconButton, Select, Tabs } from '@/ui';
import { correctedCurve, normalizedMeasurement } from './autoeqCurves';
import styles from './Eq.module.css';
import { ParametricBandRow } from './ParametricBandRow';
import { PreampSlider } from './PreampSlider';
import { ResponseGraph } from './ResponseGraph';
import {
    autoEqActive,
    autoEqAll,
    CHANNEL_LABELS,
    exportSpeakerJson,
    findTarget,
    importMeasurement,
    importSpeakerJson,
    measureChannels,
    pointCount,
} from './speakerActions';
import { SpeakerOptions } from './SpeakerOptions';
import { SpeakerProfiles } from './SpeakerProfiles';
import { applySpeakerChannel, useSpeakerEq } from './speakerStore';
import { useEqualizer } from './useEq';
import { useTargetCurves } from './useTargetCurves';

const CONFIGS: { value: string; label: MessageKey }[] = [
    { value: '2.0', label: 'settings.eq.speaker.configs.stereo' },
    { value: '5.1', label: 'settings.eq.speaker.configs.surround51' },
    { value: '7.1', label: 'settings.eq.speaker.configs.surround71' },
];

interface SpeakerBandListProps {
    bands: EqBand[];
    gainRange: { min: number; max: number };
    onChange: (bands: EqBand[]) => void;
}

function SpeakerBandList({ bands, gainRange, onChange }: SpeakerBandListProps) {
    return (
        <div className={styles.bandList}>
            {bands.map((band, i) => (
                <ParametricBandRow
                    key={`${i}-${band.freq}`}
                    band={band}
                    index={i}
                    gainRange={gainRange}
                    removable={bands.length > 1}
                    onChange={(patch) => onChange(bands.map((b, j) => (j === i ? { ...b, ...patch } : b)))}
                    onGain={(gain) => onChange(bands.map((b, j) => (j === i ? { ...b, gain } : b)))}
                    onRemove={() => onChange(bands.filter((_, j) => j !== i))}
                />
            ))}
        </div>
    );
}

interface MeasurementBarProps {
    status: string;
    busy: boolean;
    measured: boolean;
    onMeasure: () => void;
    onImport: () => void;
    onClear: () => void;
}

function MeasurementBar({ status, busy, measured, onMeasure, onImport, onClear }: MeasurementBarProps) {
    const { t } = useTranslation();
    return (
        <div className={styles.actions}>
            <span className={styles.meta} role="status" aria-live="polite">
                {status}
            </span>
            <IconButton
                label={t('settings.eq.speaker.measure')}
                icon={<Mic />}
                size="sm"
                disabled={busy}
                onClick={onMeasure}
            />
            <IconButton
                label={t('settings.eq.speaker.importMeasurement')}
                icon={<FileUp />}
                size="sm"
                onClick={onImport}
            />
            {measured && (
                <IconButton
                    label={t('settings.eq.speaker.clearMeasurement')}
                    icon={<X />}
                    size="sm"
                    onClick={onClear}
                />
            )}
        </div>
    );
}

function SpeakerLayoutBar() {
    const { t } = useTranslation();
    const config = useSpeakerEq((state) => state.config);
    const setConfig = useSpeakerEq((state) => state.setConfig);
    return (
        <div className={styles.toolbar}>
            <Field label={t('settings.eq.speaker.layout')} htmlFor="speaker-config">
                <Select
                    id="speaker-config"
                    options={CONFIGS.map((option) => ({ value: option.value, label: t(option.label) }))}
                    value={config}
                    onValueChange={(value) => isSpeakerConfig(value) && setConfig(value)}
                />
            </Field>
            <span className={styles.grow} />
            <Button variant="secondary" icon={<Download />} onClick={exportSpeakerJson}>
                {t('settings.eq.speaker.exportJson')}
            </Button>
            <Button variant="secondary" icon={<Upload />} onClick={() => void importSpeakerJson()}>
                {t('settings.eq.speaker.importJson')}
            </Button>
        </div>
    );
}

export function SpeakerEqPanel() {
    const { t } = useTranslation();
    const eq = useEqualizer();
    const state = useSpeakerEq();
    const { config, active, channels, bassCutoff, roomLimit, status } = state;
    const targets = useTargetCurves('SPEAKER_TARGETS');
    const [measuring, setMeasuring] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const channel = channels[active];
    const ids = SPEAKER_CONFIGS[config];

    useEffect(() => {
        void useSpeakerEq
            .getState()
            .init()
            .then(() => {
                const { channels: current, active: id } = useSpeakerEq.getState();
                applySpeakerChannel(current[id]);
            });
    }, []);

    const measure = async (all: boolean) => {
        setBusy(true);
        await measureChannels(all ? ids : [active], setMeasuring);
        setBusy(false);
    };

    const target = findTarget(targets, channel.targetId);
    const measurement = channel.measurement && target ? normalizedMeasurement(channel.measurement, target.data) : [];
    const anyMeasured = ids.some((id) => channels[id].measurement);

    return (
        <div className={styles.panel}>
            <SpeakerLayoutBar />
            <Tabs
                items={ids.map((id) => ({ value: id, label: t(CHANNEL_LABELS[id]) }))}
                value={active}
                onChange={state.selectChannel}
                label={t('settings.eq.speaker.channel')}
                variant="pill"
            />
            <MeasurementBar
                status={
                    measuring ??
                    (channel.measurement
                        ? pointCount(channel.measurement.length)
                        : t('settings.eq.speaker.noMeasurement'))
                }
                busy={busy}
                measured={channel.measurement !== null}
                onMeasure={() => void measure(false)}
                onImport={() => void importMeasurement(active)}
                onClear={() => {
                    state.patchChannel(active, { measurement: null });
                    setMeasuring(null);
                }}
            />
            {target && measurement.length > 0 && (
                <ResponseGraph
                    measurement={measurement}
                    target={target.data}
                    corrected={correctedCurve(measurement, channel.bands, SPEAKER_SAMPLE_RATE)}
                    limits={[bassCutoff, roomLimit]}
                />
            )}
            <SpeakerOptions targets={targets} />
            <PreampSlider value={channel.preamp} onCommit={state.setPreamp} />
            <div className={styles.actions}>
                <Button icon={<Wand2 />} disabled={!channel.measurement} onClick={() => autoEqActive(targets)}>
                    {t('settings.eq.speaker.autoEq')}
                </Button>
                <Button variant="secondary" disabled={!anyMeasured} onClick={() => autoEqAll(targets)}>
                    {t('settings.eq.speaker.autoEqAll')}
                </Button>
                <Button variant="secondary" icon={<Mic />} disabled={busy} onClick={() => void measure(true)}>
                    {t('settings.eq.speaker.measureAll')}
                </Button>
                <span className={styles.meta} role="status" aria-live="polite">
                    {status}
                </span>
            </div>
            <SpeakerBandList key={active} bands={channel.bands} gainRange={eq.gainRange} onChange={state.setBands} />
            <SpeakerProfiles />
        </div>
    );
}

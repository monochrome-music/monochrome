import { Download, FileUp, Mic, Upload, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EqBand } from '@/engine/audio/biquad';
import {
    SPEAKER_CHANNEL_LABELS,
    SPEAKER_CONFIGS,
    SPEAKER_SAMPLE_RATE,
    isSpeakerConfig,
} from '@/engine/audio/speaker-eq';
import { Button, Field, IconButton, Select, Tabs } from '@/ui';
import { correctedCurve, normalizedMeasurement } from './autoeqCurves';
import styles from './Eq.module.css';
import { ParametricBandRow } from './ParametricBandRow';
import { PreampSlider } from './PreampSlider';
import { ResponseGraph } from './ResponseGraph';
import {
    autoEqActive,
    autoEqAll,
    exportSpeakerJson,
    findTarget,
    importMeasurement,
    importSpeakerJson,
    measureChannels,
} from './speakerActions';
import { SpeakerOptions } from './SpeakerOptions';
import { SpeakerProfiles } from './SpeakerProfiles';
import { applySpeakerChannel, useSpeakerEq } from './speakerStore';
import { useEqualizer } from './useEq';
import { useTargetCurves } from './useTargetCurves';

const CONFIGS = [
    { value: '2.0', label: '2.0 Stereo' },
    { value: '5.1', label: '5.1 Surround' },
    { value: '7.1', label: '7.1 Surround' },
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
    return (
        <div className={styles.actions}>
            <span className={styles.meta} role="status" aria-live="polite">
                {status}
            </span>
            <IconButton
                label="Measure room with pink noise"
                icon={<Mic />}
                size="sm"
                disabled={busy}
                onClick={onMeasure}
            />
            <IconButton label="Import measurement file" icon={<FileUp />} size="sm" onClick={onImport} />
            {measured && <IconButton label="Clear measurement" icon={<X />} size="sm" onClick={onClear} />}
        </div>
    );
}

function SpeakerLayoutBar() {
    const config = useSpeakerEq((state) => state.config);
    const setConfig = useSpeakerEq((state) => state.setConfig);
    return (
        <div className={styles.toolbar}>
            <Field label="Layout" htmlFor="speaker-config">
                <Select
                    id="speaker-config"
                    options={CONFIGS}
                    value={config}
                    onValueChange={(value) => isSpeakerConfig(value) && setConfig(value)}
                />
            </Field>
            <span className={styles.grow} />
            <Button variant="secondary" icon={<Download />} onClick={exportSpeakerJson}>
                Export JSON
            </Button>
            <Button variant="secondary" icon={<Upload />} onClick={() => void importSpeakerJson()}>
                Import JSON
            </Button>
        </div>
    );
}

export function SpeakerEqPanel() {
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
                items={ids.map((id) => ({ value: id, label: SPEAKER_CHANNEL_LABELS[id] }))}
                value={active}
                onChange={state.selectChannel}
                label="Speaker channel"
                variant="pill"
            />
            <MeasurementBar
                status={measuring ?? (channel.measurement ? `${channel.measurement.length} pts` : 'No measurement')}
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
                    AutoEQ
                </Button>
                <Button variant="secondary" disabled={!anyMeasured} onClick={() => autoEqAll(targets)}>
                    AutoEQ All
                </Button>
                <Button variant="secondary" icon={<Mic />} disabled={busy} onClick={() => void measure(true)}>
                    Measure All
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

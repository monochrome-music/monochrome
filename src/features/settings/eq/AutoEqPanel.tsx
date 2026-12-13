import { Wand2 } from 'lucide-react';
import { useState } from 'react';
import { runAutoEq } from '@/engine/audio/autoeq-engine';
import { fetchHeadphoneData, type HeadphoneEntry } from '@/engine/audio/autoeq-importer';
import type { EqBand } from '@/engine/audio/biquad';
import { AUTOEQ } from '@/engine/audio/eq-storage';
import { getSetting, setSetting } from '@/engine/storage/settings';
import { Button, Field, Select, Switch, toast } from '@/ui';
import { useDef } from '../useDef';
import { AutoEqProfiles } from './AutoEqProfiles';
import { correctedCurve, normalizedMeasurement } from './autoeqCurves';
import styles from './Eq.module.css';
import { HeadphoneSearch } from './HeadphoneSearch';
import { NumberSelectField } from './NumberSelectField';
import { ResponseGraph } from './ResponseGraph';
import { equalizer } from './useEq';
import { useTargetCurves } from './useTargetCurves';

const BAND_COUNTS = [5, 10, 15, 20, 32].map((n) => ({ value: String(n), label: String(n) }));
const MAX_FREQS = [6000, 8000, 10000, 16000, 20000, 22000].map((n) => ({ value: String(n), label: `${n / 1000}k` }));
const SAMPLE_RATES = [44100, 48000, 96000].map((n) => ({ value: String(n), label: `${n / 1000}k` }));

const defaultTargetId = (entry: HeadphoneEntry | undefined) =>
    entry?.type === 'in-ear' ? 'harman_ie_2019' : 'harman_oe_2018';

const useHeadphoneMeasurement = (onLoaded: (entry: HeadphoneEntry) => void) => {
    const [last] = useDef(AUTOEQ.lastHeadphone);
    const [headphone, setHeadphone] = useState<HeadphoneEntry | null>(last?.entry ?? null);
    const [measurement, setMeasurement] = useState(last?.measurementData ?? []);
    const [loading, setLoading] = useState(false);

    const select = async (entry: HeadphoneEntry) => {
        setHeadphone(entry);
        setLoading(true);
        try {
            const data = await fetchHeadphoneData(entry);
            setMeasurement(data);
            onLoaded(entry);
            setSetting(AUTOEQ.lastHeadphone, { entry, measurementData: data, savedAt: Date.now() });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Could not load measurement');
        } finally {
            setLoading(false);
        }
    };

    return { headphone, measurement, loading, select };
};

export function AutoEqPanel() {
    const [sampleRate, setSampleRate] = useDef(AUTOEQ.sampleRate);
    const targets = useTargetCurves('TARGETS');
    const [targetId, setTargetId] = useState(() => defaultTargetId(getSetting(AUTOEQ.lastHeadphone)?.entry));
    const [bandCount, setBandCount] = useState(10);
    const [maxFreq, setMaxFreq] = useState(16000);
    const [autoPreamp, setAutoPreamp] = useState(true);
    const [bands, setBands] = useState<EqBand[]>([]);
    const { headphone, measurement, loading, select } = useHeadphoneMeasurement((entry) => {
        setBands([]);
        setTargetId(defaultTargetId(entry));
    });

    const target = targets.find((curve) => curve.id === targetId) ?? null;

    const run = () => {
        if (!target || !measurement.length) return;
        const next = runAutoEq(measurement, target.data, bandCount, { maxFreq, sampleRate });
        if (!next.length) return toast.warning('No correction needed for this target');
        equalizer.applyBands(next, { skipPreamp: !autoPreamp });
        setBands(next);
        toast.success(`Applied ${next.length} filters`);
    };

    const normalized = target ? normalizedMeasurement(measurement, target.data) : [];

    return (
        <div className={styles.panel}>
            <HeadphoneSearch selected={headphone} loading={loading} onSelect={(entry) => void select(entry)} />
            {headphone && <div className={styles.meta}>Selected: {headphone.name}</div>}
            {target && measurement.length > 0 && (
                <ResponseGraph
                    measurement={normalized}
                    target={target.data}
                    corrected={bands.length ? correctedCurve(normalized, bands, sampleRate) : []}
                />
            )}
            <div className={styles.toolbar}>
                <Field label="Target" htmlFor="autoeq-target">
                    <Select
                        id="autoeq-target"
                        options={targets.map((curve) => ({ value: curve.id, label: curve.label }))}
                        value={targetId}
                        onValueChange={setTargetId}
                    />
                </Field>
                <NumberSelectField
                    id="autoeq-bands"
                    label="Filter Bands"
                    options={BAND_COUNTS}
                    value={bandCount}
                    onChange={setBandCount}
                />
                <NumberSelectField
                    id="autoeq-max-freq"
                    label="Max Hz"
                    options={MAX_FREQS}
                    value={maxFreq}
                    onChange={setMaxFreq}
                />
                <NumberSelectField
                    id="autoeq-sample-rate"
                    label="Sample Rate"
                    options={SAMPLE_RATES}
                    value={sampleRate}
                    onChange={setSampleRate}
                />
            </div>
            <div className={styles.actions}>
                <Button icon={<Wand2 />} disabled={!target || !measurement.length || loading} onClick={run}>
                    Run AutoEQ
                </Button>
                <label className={styles.inline}>
                    <Switch size="sm" checked={autoPreamp} onCheckedChange={setAutoPreamp} label="Auto Preamp" />
                    Auto Preamp
                </label>
            </div>
            <AutoEqProfiles
                draft={
                    headphone && target && bands.length
                        ? { headphone, target, bands, measurement: normalized, maxFreq, sampleRate }
                        : null
                }
            />
        </div>
    );
}

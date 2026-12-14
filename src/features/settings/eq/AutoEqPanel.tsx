import { Wand2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { runAutoEq } from '@/engine/audio/autoeq-engine';
import { fetchHeadphoneData, type HeadphoneEntry } from '@/engine/audio/autoeq-importer';
import type { EqBand } from '@/engine/audio/biquad';
import { AUTOEQ } from '@/engine/audio/eq-storage';
import { getSetting, setSetting } from '@/engine/storage/settings';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { Button, Field, Select, Switch, toast } from '@/ui';
import { kilo } from '../format';
import { useDef } from '../useDef';
import { AutoEqProfiles } from './AutoEqProfiles';
import { correctedCurve, normalizedMeasurement } from './autoeqCurves';
import styles from './Eq.module.css';
import { HeadphoneSearch } from './HeadphoneSearch';
import { NumberSelectField } from './NumberSelectField';
import { ResponseGraph } from './ResponseGraph';
import { equalizer } from './useEq';
import { useTargetCurves } from './useTargetCurves';

const BAND_COUNTS = [5, 10, 15, 20, 32];
const MAX_FREQS = [6000, 8000, 10000, 16000, 20000, 22000];
const SAMPLE_RATES = [44100, 48000, 96000];

const countOptions = (values: number[]) => values.map((n) => ({ value: String(n), label: formatNumber(n) }));
const kiloOptions = (values: number[]) => values.map((n) => ({ value: String(n), label: kilo(n) }));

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
            toast.error(error instanceof Error ? error.message : i18n.t('settings.eq.autoeq.loadFailed'));
        } finally {
            setLoading(false);
        }
    };

    return { headphone, measurement, loading, select };
};

export function AutoEqPanel() {
    const { t } = useTranslation();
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
        if (!next.length) return toast.warning(t('settings.eq.autoeq.noCorrection'));
        equalizer.applyBands(next, { skipPreamp: !autoPreamp });
        setBands(next);
        toast.success(t('settings.eq.autoeq.applied', { count: next.length }));
    };

    const normalized = target ? normalizedMeasurement(measurement, target.data) : [];

    return (
        <div className={styles.panel}>
            <HeadphoneSearch selected={headphone} loading={loading} onSelect={(entry) => void select(entry)} />
            {headphone && (
                <div className={styles.meta}>{t('settings.eq.autoeq.selected', { name: headphone.name })}</div>
            )}
            {target && measurement.length > 0 && (
                <ResponseGraph
                    measurement={normalized}
                    target={target.data}
                    corrected={bands.length ? correctedCurve(normalized, bands, sampleRate) : []}
                />
            )}
            <div className={styles.toolbar}>
                <Field label={t('settings.eq.target')} htmlFor="autoeq-target">
                    <Select
                        id="autoeq-target"
                        options={targets.map((curve) => ({ value: curve.id, label: curve.label }))}
                        value={targetId}
                        onValueChange={setTargetId}
                    />
                </Field>
                <NumberSelectField
                    id="autoeq-bands"
                    label={t('settings.eq.autoeq.filterBands')}
                    options={countOptions(BAND_COUNTS)}
                    value={bandCount}
                    onChange={setBandCount}
                />
                <NumberSelectField
                    id="autoeq-max-freq"
                    label={t('settings.eq.maxHz')}
                    options={kiloOptions(MAX_FREQS)}
                    value={maxFreq}
                    onChange={setMaxFreq}
                />
                <NumberSelectField
                    id="autoeq-sample-rate"
                    label={t('settings.eq.autoeq.sampleRate')}
                    options={kiloOptions(SAMPLE_RATES)}
                    value={sampleRate}
                    onChange={setSampleRate}
                />
            </div>
            <div className={styles.actions}>
                <Button icon={<Wand2 />} disabled={!target || !measurement.length || loading} onClick={run}>
                    {t('settings.eq.autoeq.run')}
                </Button>
                <label className={styles.inline}>
                    <Switch
                        size="sm"
                        checked={autoPreamp}
                        onCheckedChange={setAutoPreamp}
                        label={t('settings.eq.autoeq.autoPreamp')}
                    />
                    {t('settings.eq.autoeq.autoPreamp')}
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

import { Download, Plus, RotateCcw, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { EqBand } from '@/engine/audio/biquad';
import { MAX_BANDS, MIN_BANDS, type EqSnapshot } from '@/engine/audio/eq-storage';
import { i18n } from '@/i18n';
import { Button, toast } from '@/ui';
import { downloadFile, pickTextFile } from '../files';
import styles from './Eq.module.css';
import { ParametricBandRow } from './ParametricBandRow';
import { PreampSlider } from './PreampSlider';
import { PresetPicker } from './PresetPicker';
import { equalizer, useEqualizer } from './useEq';

const bandsOf = (eq: EqSnapshot): EqBand[] =>
    eq.frequencies.map((freq, id) => ({
        id,
        freq,
        gain: eq.gains[id] ?? 0,
        type: eq.types[id] ?? 'peaking',
        q: eq.qs[id] ?? 1,
        channel: eq.channels[id] ?? 'stereo',
        enabled: true,
    }));

const nextFrequency = (bands: readonly EqBand[]) => {
    const used = bands.map((band) => band.freq);
    const candidates = [1000, 500, 2000, 250, 4000, 125, 8000, 63, 16000];
    return candidates.find((freq) => !used.includes(freq)) ?? 1000;
};

const newBand = (bands: readonly EqBand[]): EqBand => ({
    id: bands.length,
    freq: nextFrequency(bands),
    gain: 0,
    type: 'peaking',
    q: 1,
    channel: 'stereo',
    enabled: true,
});

export function ParametricPanel() {
    const { t } = useTranslation();
    const eq = useEqualizer();
    const bands = bandsOf(eq);
    const apply = (next: EqBand[]) => equalizer.applyBands(next, { skipPreamp: true });

    const importText = async () => {
        const text = await pickTextFile('.txt,text/plain');
        if (text === null) return;
        if (equalizer.importText(text)) toast.success(i18n.t('settings.eq.graphic.imported'));
        else toast.error(i18n.t('settings.eq.graphic.importFailed'));
    };

    return (
        <div className={styles.panel}>
            <PresetPicker
                bandCount={eq.bandCount}
                gains={eq.gains}
                value={eq.preset}
                onApply={(key) => equalizer.applyPreset(key)}
            />
            <div className={styles.bandList}>
                {bands.map((band, i) => (
                    <ParametricBandRow
                        key={`${i}-${band.freq}`}
                        band={band}
                        index={i}
                        gainRange={eq.gainRange}
                        removable={bands.length > MIN_BANDS}
                        onChange={(patch) => apply(bands.map((b) => (b.id === band.id ? { ...b, ...patch } : b)))}
                        onGain={(gain) => equalizer.setBandGain(i, gain)}
                        onRemove={() => apply(bands.filter((b) => b.id !== band.id))}
                    />
                ))}
            </div>
            <PreampSlider value={eq.preamp} onCommit={(db) => equalizer.setPreamp(db)} />
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    icon={<Plus />}
                    disabled={bands.length >= MAX_BANDS}
                    onClick={() => apply([...bands, newBand(bands)])}
                >
                    {t('settings.eq.parametric.addBand')}
                </Button>
                <Button variant="secondary" icon={<RotateCcw />} onClick={() => equalizer.reset()}>
                    {t('common.actions.reset')}
                </Button>
                <Button variant="secondary" icon={<Upload />} onClick={() => void importText()}>
                    {t('common.actions.import')}
                </Button>
                <Button
                    variant="secondary"
                    icon={<Download />}
                    onClick={() => downloadFile('parametric-eq.txt', equalizer.exportText(), 'text/plain')}
                >
                    {t('common.actions.export')}
                </Button>
            </div>
        </div>
    );
}

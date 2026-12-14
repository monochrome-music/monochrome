import { Download, FileCode, RotateCcw, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MAX_BANDS, MIN_BANDS } from '@/engine/audio/eq-storage';
import {
    formatGraphicEqApo,
    formatGraphicEqFilters,
    mapPointsToBands,
    parseGraphicEqImport,
} from '@/engine/audio/graphic-eq-text';
import { i18n } from '@/i18n';
import { Button, toast } from '@/ui';
import { downloadFile, pickTextFile } from '../files';
import { BandSlider } from './BandSlider';
import { CommitInput } from './CommitInput';
import styles from './Eq.module.css';
import { PreampSlider } from './PreampSlider';
import { PresetPicker } from './PresetPicker';
import { graphicEq, useGraphicEq } from './useEq';

const BAND_RANGE = 12;

interface GraphicRangeBarProps {
    bandCount: number;
    freqRange: { min: number; max: number };
}

function GraphicRangeBar({ bandCount, freqRange }: GraphicRangeBarProps) {
    const { t } = useTranslation();
    return (
        <div className={styles.toolbar}>
            <CommitInput
                label={t('settings.eq.graphic.bands')}
                value={bandCount}
                min={MIN_BANDS}
                max={MAX_BANDS}
                onCommit={(count) => graphicEq.setBandCount(count)}
            />
            <CommitInput
                label={t('settings.eq.minHz')}
                value={freqRange.min}
                min={10}
                max={freqRange.max}
                onCommit={(min) => graphicEq.setFreqRange(min, freqRange.max)}
            />
            <CommitInput
                label={t('settings.eq.maxHz')}
                value={freqRange.max}
                min={freqRange.min}
                max={96000}
                onCommit={(max) => graphicEq.setFreqRange(freqRange.min, max)}
            />
        </div>
    );
}

export function GraphicEqPanel() {
    const { t } = useTranslation();
    const eq = useGraphicEq();

    const exportText = () =>
        downloadFile('legacy-eq.txt', formatGraphicEqFilters(eq.preamp, eq.frequencies, eq.gains), 'text/plain');

    const exportApo = () =>
        downloadFile('legacy-eq-apo.txt', formatGraphicEqApo(eq.preamp, eq.frequencies, eq.gains), 'text/plain');

    const importText = async () => {
        const text = await pickTextFile('.txt,.csv');
        if (text === null) return;
        const parsed = parseGraphicEqImport(text);
        if (!parsed.points.length) return toast.error(i18n.t('settings.eq.graphic.importFailed'));
        graphicEq.applyPreset(
            '',
            mapPointsToBands(parsed.points, eq.frequencies, { min: -BAND_RANGE, max: BAND_RANGE })
        );
        if (parsed.preamp !== null) graphicEq.setPreamp(parsed.preamp);
        toast.success(i18n.t('settings.eq.graphic.imported'));
    };

    return (
        <div className={styles.panel}>
            <GraphicRangeBar bandCount={eq.bandCount} freqRange={eq.freqRange} />
            <PresetPicker
                bandCount={eq.bandCount}
                gains={eq.gains}
                value={eq.preset}
                onApply={(key, gains) => graphicEq.applyPreset(key, gains)}
            />
            <div className={styles.bands}>
                {eq.frequencies.map((frequency, i) => (
                    <BandSlider
                        key={i}
                        frequency={frequency}
                        gain={eq.gains[i] ?? 0}
                        range={BAND_RANGE}
                        onChange={(gain) => graphicEq.setBandGain(i, gain)}
                    />
                ))}
            </div>
            <PreampSlider value={eq.preamp} onCommit={(db) => graphicEq.setPreamp(db)} />
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    icon={<RotateCcw />}
                    onClick={() => graphicEq.applyPreset('flat', new Array<number>(eq.bandCount).fill(0))}
                >
                    {t('common.actions.reset')}
                </Button>
                <Button variant="secondary" icon={<Upload />} onClick={() => void importText()}>
                    {t('common.actions.import')}
                </Button>
                <Button variant="secondary" icon={<Download />} onClick={exportText}>
                    {t('common.actions.export')}
                </Button>
                <Button variant="secondary" icon={<FileCode />} onClick={exportApo}>
                    {t('settings.eq.graphic.exportApo')}
                </Button>
            </div>
        </div>
    );
}

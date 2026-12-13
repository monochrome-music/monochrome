import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { setSettingValue, useSetting } from '@/stores/settings';
import { IconButton, Tabs } from '@/ui';
import { SwitchRow } from '../rows/SwitchRow';
import { AutoEqPanel } from './AutoEqPanel';
import styles from './Eq.module.css';
import { EqHowTo } from './EqHowTo';
import { GraphicEqPanel } from './GraphicEqPanel';
import { ParametricPanel } from './ParametricPanel';
import { SpeakerEqPanel } from './SpeakerEqPanel';
import { applyEqMode, useEqualizer, useGraphicEq, type EqMode } from './useEq';

const MODES: { value: EqMode; label: string }[] = [
    { value: 'legacy', label: 'Legacy EQ' },
    { value: 'parametric', label: 'Parametric EQ' },
    { value: 'autoeq', label: 'AutoEQ' },
    { value: 'speaker', label: 'Speaker EQ' },
];

export function EqStudio() {
    const mode = useSetting('eqActiveMode');
    const parametric = useEqualizer();
    const graphic = useGraphicEq();
    const enabled = parametric.enabled || graphic.enabled;
    const [howTo, setHowTo] = useState(false);

    const selectMode = (next: EqMode) => {
        setSettingValue('eqActiveMode', next);
        applyEqMode(next, enabled);
    };

    return (
        <>
            <SwitchRow
                label="EQ Studio"
                description="Graphic, parametric, AutoEQ and speaker room correction"
                checked={enabled}
                onCheckedChange={(next) => applyEqMode(mode, next)}
            />
            <div className={styles.studio}>
                <div className={styles.modeRow}>
                    <Tabs items={MODES} value={mode} onChange={selectMode} label="Equalizer mode" variant="pill" />
                    <IconButton
                        label="How to use"
                        icon={<CircleHelp />}
                        size="sm"
                        active={howTo}
                        onClick={() => setHowTo((open) => !open)}
                    />
                </div>
                {howTo && <EqHowTo mode={mode} />}
                {mode === 'legacy' && <GraphicEqPanel />}
                {mode === 'parametric' && <ParametricPanel />}
                {mode === 'autoeq' && <AutoEqPanel />}
                {mode === 'speaker' && <SpeakerEqPanel />}
            </div>
        </>
    );
}

import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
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

const MODES: { value: EqMode; label: MessageKey }[] = [
    { value: 'legacy', label: 'settings.eq.modes.legacy' },
    { value: 'parametric', label: 'settings.eq.modes.parametric' },
    { value: 'autoeq', label: 'settings.eq.modes.autoeq' },
    { value: 'speaker', label: 'settings.eq.modes.speaker' },
];

export function EqStudio() {
    const { t } = useTranslation();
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
                label={t('settings.audio.eqStudio.label')}
                description={t('settings.eq.studioDescription')}
                checked={enabled}
                onCheckedChange={(next) => applyEqMode(mode, next)}
            />
            <div className={styles.studio}>
                <div className={styles.modeRow}>
                    <Tabs
                        items={MODES.map((item) => ({ value: item.value, label: t(item.label) }))}
                        value={mode}
                        onChange={selectMode}
                        label={t('settings.eq.modeLabel')}
                        variant="pill"
                    />
                    <IconButton
                        label={t('settings.eq.howTo.label')}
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

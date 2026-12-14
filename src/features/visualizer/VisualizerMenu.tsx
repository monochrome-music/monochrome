import { AudioWaveform, ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { VISUALIZER_PRESETS } from '@/engine/visualizers';
import { useSetting } from '@/stores/settings';
import { IconButton, Menu, MenuItem, MenuLabel, MenuSeparator } from '@/ui';
import {
    selectVisualizerPreset,
    setVisualizerEnabled,
    toggleVisualizerCycle,
    visualizerPresetLabel,
    visualizerNext,
    visualizerPrev,
} from './controls';

export function VisualizerMenu({ className }: { className?: string }) {
    const { t } = useTranslation();
    const enabled = useSetting('visualizer');
    const preset = useSetting('visualizerPreset');
    const cycle = useSetting('butterchurnCycle');
    return (
        <Menu
            label={t('player.visualizer.label')}
            placement="bottom-end"
            trigger={(props) => (
                <IconButton
                    {...props}
                    label={t('player.visualizer.label')}
                    icon={<AudioWaveform />}
                    variant="glass"
                    round
                    active={enabled}
                    className={className}
                />
            )}
        >
            <MenuItem checked={enabled} keepOpen onSelect={() => void setVisualizerEnabled(!enabled)}>
                {t('player.visualizer.show')}
            </MenuItem>
            <MenuSeparator />
            <MenuLabel>{t('player.visualizer.preset')}</MenuLabel>
            {VISUALIZER_PRESETS.map((item) => (
                <MenuItem
                    key={item.key}
                    checked={preset === item.key}
                    disabled={!enabled}
                    keepOpen
                    onSelect={() => selectVisualizerPreset(item.key)}
                >
                    {visualizerPresetLabel(item.key)}
                </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem
                icon={<ChevronLeft className="rtl-mirror" />}
                hint="["
                disabled={!enabled}
                keepOpen
                onSelect={visualizerPrev}
            >
                {t('player.visualizer.previousPreset')}
            </MenuItem>
            <MenuItem
                icon={<ChevronRight className="rtl-mirror" />}
                hint="]"
                disabled={!enabled}
                keepOpen
                onSelect={visualizerNext}
            >
                {t('player.visualizer.nextPreset')}
            </MenuItem>
            {preset === 'butterchurn' && (
                <MenuItem icon={<Repeat />} hint="\" checked={cycle} keepOpen onSelect={toggleVisualizerCycle}>
                    {t('player.visualizer.autoCycle')}
                </MenuItem>
            )}
        </Menu>
    );
}

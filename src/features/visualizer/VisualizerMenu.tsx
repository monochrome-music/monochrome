import { AudioWaveform, ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import { VISUALIZER_PRESETS } from '@/engine/visualizers';
import { useSetting } from '@/stores/settings';
import { IconButton, Menu, MenuItem, MenuLabel, MenuSeparator } from '@/ui';
import {
    selectVisualizerPreset,
    setVisualizerEnabled,
    toggleVisualizerCycle,
    visualizerNext,
    visualizerPrev,
} from './controls';

export function VisualizerMenu({ className }: { className?: string }) {
    const enabled = useSetting('visualizer');
    const preset = useSetting('visualizerPreset');
    const cycle = useSetting('butterchurnCycle');
    return (
        <Menu
            label="Visualizer"
            placement="bottom-end"
            trigger={(props) => (
                <IconButton
                    {...props}
                    label="Visualizer"
                    icon={<AudioWaveform />}
                    variant="glass"
                    round
                    active={enabled}
                    className={className}
                />
            )}
        >
            <MenuItem checked={enabled} keepOpen onSelect={() => void setVisualizerEnabled(!enabled)}>
                Show visualizer
            </MenuItem>
            <MenuSeparator />
            <MenuLabel>Preset</MenuLabel>
            {VISUALIZER_PRESETS.map((item) => (
                <MenuItem
                    key={item.key}
                    checked={preset === item.key}
                    disabled={!enabled}
                    keepOpen
                    onSelect={() => selectVisualizerPreset(item.key)}
                >
                    {item.label}
                </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem icon={<ChevronLeft />} hint="[" disabled={!enabled} keepOpen onSelect={visualizerPrev}>
                Previous
            </MenuItem>
            <MenuItem icon={<ChevronRight />} hint="]" disabled={!enabled} keepOpen onSelect={visualizerNext}>
                Next
            </MenuItem>
            {preset === 'butterchurn' && (
                <MenuItem icon={<Repeat />} hint="\" checked={cycle} keepOpen onSelect={toggleVisualizerCycle}>
                    Auto-cycle presets
                </MenuItem>
            )}
        </Menu>
    );
}

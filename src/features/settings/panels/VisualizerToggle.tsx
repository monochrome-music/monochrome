import { setVisualizerEnabled } from '@/features/visualizer/controls';
import { useSetting } from '@/stores/settings';
import { SwitchRow } from '../rows/SwitchRow';

export function VisualizerToggle() {
    const enabled = useSetting('visualizer');
    return (
        <SwitchRow
            label="Fullscreen Visualizer"
            description="Show the visualizer in fullscreen"
            checked={enabled}
            onCheckedChange={(next) => void setVisualizerEnabled(next)}
        />
    );
}

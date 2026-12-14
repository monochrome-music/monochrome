import { useTranslation } from 'react-i18next';
import { setVisualizerEnabled } from '@/features/visualizer/controls';
import { useSetting } from '@/stores/settings';
import { SwitchRow } from '../rows/SwitchRow';

export function VisualizerToggle() {
    const { t } = useTranslation();
    const enabled = useSetting('visualizer');
    return (
        <SwitchRow
            label={t('settings.appearance.visualizer.label')}
            description={t('settings.appearance.visualizer.description')}
            checked={enabled}
            onCheckedChange={(next) => void setVisualizerEnabled(next)}
        />
    );
}

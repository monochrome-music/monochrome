import { useEffect } from 'react';
import { i18n } from '@/i18n';
import { decodeTheme, validateTheme } from '@/engine/theme/model';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { confirm, toast } from '@/ui';

const readHash = (): string | null => {
    const match = location.hash.match(/^#theme=(MT1\.[A-Za-z0-9_-]+)$/);
    return match?.[1] ?? null;
};

const importFromHash = async () => {
    const code = readHash();
    if (!code) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    const spec = decodeTheme(code);
    if (!spec) {
        toast.error(i18n.t('settings.appearance.theme.studio.invalid'));
        return;
    }
    const ok = await confirm({
        title: i18n.t('settings.appearance.theme.studio.applyTitle', { name: spec.name }),
        description: spec.author ? i18n.t('settings.appearance.theme.studio.by', { author: spec.author }) : undefined,
        confirmLabel: i18n.t('settings.appearance.theme.studio.apply'),
    });
    if (!ok) return;
    const saved = getSettingValue('savedThemes').filter((item) => item.name !== spec.name);
    setSettingValue('savedThemes', [validateTheme(spec), ...saved].slice(0, 50));
    setSettingValue('themeSpec', spec);
    setSettingValue('theme', 'custom');
};

export const useThemeLink = (): void => {
    useEffect(() => {
        void importFromHash();
        const onHash = () => void importFromHash();
        addEventListener('hashchange', onHash);
        return () => removeEventListener('hashchange', onHash);
    }, []);
};

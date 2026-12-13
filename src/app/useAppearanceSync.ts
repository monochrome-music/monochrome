import { useLayoutEffect } from 'react';
import { useSetting } from '@/stores/settings';

export const useAppearanceSync = (): void => {
    const fontSize = useSetting('fontSize');
    const disableBlur = useSetting('disableBlur');
    const albumBackground = useSetting('albumBackground');

    useLayoutEffect(() => {
        document.documentElement.style.setProperty('--font-size-scale', `${fontSize}%`);
    }, [fontSize]);

    useLayoutEffect(() => {
        document.documentElement.classList.toggle('disable-blur-effects', disableBlur);
    }, [disableBlur]);

    useLayoutEffect(() => {
        document.documentElement.classList.toggle('no-page-background', !albumBackground);
    }, [albumBackground]);
};

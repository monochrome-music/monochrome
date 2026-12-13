import { useLayoutEffect } from 'react';
import { useSetting } from '@/stores/settings';
import { resolveFont } from './fonts';

const createNode = (stylesheet: string | null, face: string | null): HTMLElement | null => {
    if (stylesheet) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = stylesheet;
        return link;
    }
    if (!face) return null;
    const style = document.createElement('style');
    style.textContent = face;
    return style;
};

export const useFontSync = (): void => {
    const config = useSetting('fontConfig');
    const uploaded = useSetting('customFonts');

    useLayoutEffect(() => {
        const { family, stylesheet, face } = resolveFont(config, uploaded);
        const root = document.documentElement;
        const node = createNode(stylesheet, face);
        root.style.setProperty('--font-family', family);
        if (node) document.head.append(node);
        return () => {
            root.style.removeProperty('--font-family');
            node?.remove();
        };
    }, [config, uploaded]);
};

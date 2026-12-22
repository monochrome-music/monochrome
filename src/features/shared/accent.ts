import { useEffect } from 'react';
import { create } from 'zustand';
import { useResolvedTheme } from '@/features/theme/theme';
import { accentFor, vibrantColor, type Rgb } from '@/lib/vibrant';
import { useCovers } from '@/stores/customCovers';
import { usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';

const SAMPLE_SIZE = 64;

const usePageAccentStore = create<{ src: string | null }>(() => ({ src: null }));

export const usePageAccent = (src: string | null | undefined): void => {
    useEffect(() => {
        if (!src) return;
        usePageAccentStore.setState({ src });
        return () => {
            if (usePageAccentStore.getState().src === src) usePageAccentStore.setState({ src: null });
        };
    }, [src]);
};

const cache = new Map<string, Promise<Rgb | null>>();

const sample = (src: string): Promise<Rgb | null> => {
    const cached = cache.get(src);
    if (cached) return cached;
    const result = new Promise<Rgb | null>((resolve) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
            const scale = Math.min(1, SAMPLE_SIZE / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.floor(image.naturalHeight * scale));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) return resolve(null);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            try {
                resolve(vibrantColor(context.getImageData(0, 0, canvas.width, canvas.height).data));
            } catch {
                resolve(null);
            }
        };
        image.onerror = () => resolve(null);
        image.src = src;
    });
    cache.set(src, result);
    return result;
};

const apply = (color: Rgb | null, light: boolean) => {
    const root = document.documentElement.style;
    if (!color) {
        root.removeProperty('--accent-rgb');
        root.removeProperty('--color-on-primary');
        return;
    }
    const { accent, onAccent } = accentFor(color, light);
    root.setProperty('--accent-rgb', accent.join(' '));
    root.setProperty('--color-on-primary', onAccent);
};

export const useAccentSync = (): void => {
    const enabled = useSetting('dynamicColor');
    const page = usePageAccentStore((state) => state.src);
    const track = usePlayer((state) => state.track);
    const cover = useCovers().track(track, 80);
    const { light, theme } = useResolvedTheme();
    const src = enabled && theme !== 'custom' ? (page ?? cover) : null;

    useEffect(() => {
        if (!src) return apply(null, light);
        let current = true;
        void sample(src).then((color) => current && apply(color, light));
        return () => {
            current = false;
        };
    }, [src, light]);
};

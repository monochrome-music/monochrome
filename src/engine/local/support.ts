import { isSafari } from '@/engine/audio/platform';

type LocalFilesSupport = { supported: true } | { supported: false; reason: 'brave' | 'engine' | 'generic' };

interface BrandedNavigator {
    userAgentData?: { brands?: { brand: string }[] };
}

export const localFilesSupport = (): LocalFilesSupport => {
    if ('showDirectoryPicker' in window) return { supported: true };
    const brands = (navigator as BrandedNavigator).userAgentData?.brands ?? [];
    if (brands.some(({ brand }) => /brave/i.test(brand))) return { supported: false, reason: 'brave' };
    if (isSafari || /firefox/i.test(navigator.userAgent)) return { supported: false, reason: 'engine' };
    return { supported: false, reason: 'generic' };
};

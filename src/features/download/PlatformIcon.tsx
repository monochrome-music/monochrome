import { siAndroid, siApple, siLinux } from 'simple-icons';
import type { PlatformId } from '@/engine/app-downloads/releases';
import { BrandIcon } from '@/ui';

const WINDOWS = {
    title: 'Windows',
    path: 'M9.146 10.434c.005 1.999.011 5.395.016 8.035 3.614.489 7.228.992 10.836 1.531 0-3.151.004-6.289 0-9.287-3.617 0-7.233-.279-10.852-.279M0 10.435v6.786c2.726.368 5.452.72 8.172 1.121.005-2.625-.002-5.252-.002-7.877-2.724.005-5.447-.039-8.17-.03m0-7.592v6.767c2.726.007 5.452-.034 8.177-.031-.002-2.62-.002-5.236-.005-7.856C5.445 2.065 2.717 2.426 0 2.843m20 6.628c-3.612.014-7.224.069-10.838.08-.002-2.663-.002-5.322 0-7.983C12.769 1.018 16.384.501 19.998 0 20 3.158 19.998 6.314 20 9.472',
};

export function PlatformIcon({ id, className }: { id: PlatformId; className?: string }) {
    if (id === 'windows') return <BrandIcon icon={WINDOWS} viewBox="0 0 20 20" className={className} />;
    const icon = id === 'android' ? siAndroid : id === 'linux' ? siLinux : siApple;
    return <BrandIcon icon={icon} className={className} />;
}

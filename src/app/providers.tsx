import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MotionProvider } from '@/ui/motion/MotionProvider';
import { ConfirmHost } from '@/ui/overlay/ConfirmHost';
import { PortalProvider } from '@/ui/overlay/PortalProvider';
import { Toaster } from '@/ui/overlay/Toaster';

export function Providers({ children }: { children: ReactNode }) {
    const { i18n } = useTranslation();
    return (
        <DirectionProvider direction={i18n.dir()}>
            <MotionProvider>
                <PortalProvider>
                    {children}
                    <Toaster />
                    <ConfirmHost />
                </PortalProvider>
            </MotionProvider>
        </DirectionProvider>
    );
}

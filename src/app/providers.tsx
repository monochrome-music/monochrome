import type { ReactNode } from 'react';
import { MotionProvider } from '@/ui/motion/MotionProvider';
import { ConfirmHost } from '@/ui/overlay/ConfirmHost';
import { PortalProvider } from '@/ui/overlay/PortalProvider';
import { Toaster } from '@/ui/overlay/Toaster';

export function Providers({ children }: { children: ReactNode }) {
    return (
        <MotionProvider>
            <PortalProvider>
                {children}
                <Toaster />
                <ConfirmHost />
            </PortalProvider>
        </MotionProvider>
    );
}

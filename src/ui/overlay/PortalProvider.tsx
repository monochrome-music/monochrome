import { useState, type ReactNode } from 'react';
import { PortalContext } from './portalContext';

export function PortalProvider({ children }: { children: ReactNode }) {
    const [root, setRoot] = useState<HTMLDivElement | null>(null);
    return (
        <PortalContext value={root}>
            {children}
            <div ref={setRoot} id="portal-root" />
        </PortalContext>
    );
}

import { use, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PortalContext } from './portalContext';

export function Portal({ children }: { children: ReactNode }) {
    const root = use(PortalContext);
    return root ? createPortal(children, root) : null;
}

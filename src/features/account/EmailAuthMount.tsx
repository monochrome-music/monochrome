import { lazy, Suspense } from 'react';
import { useEmailAuth } from './emailAuthStore';

const EmailAuthModal = lazy(() => import('./EmailAuthModal').then((module) => ({ default: module.EmailAuthModal })));

export function EmailAuthMount() {
    const open = useEmailAuth((state) => state.open);
    if (!open) return null;
    return (
        <Suspense fallback={null}>
            <EmailAuthModal />
        </Suspense>
    );
}

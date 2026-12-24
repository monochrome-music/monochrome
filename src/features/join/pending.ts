import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { invitePath } from '@/features/shared';
import { useAuth } from '@/stores/auth';

const KEY = 'monochrome-pending-invite';

export const rememberInvite = (code: string): void => {
    try {
        sessionStorage.setItem(KEY, code);
    } catch {
        return;
    }
};

const takeInvite = (): string | null => {
    try {
        const code = sessionStorage.getItem(KEY);
        sessionStorage.removeItem(KEY);
        return code;
    } catch {
        return null;
    }
};

export function usePendingInvite(): void {
    const signedIn = useAuth((state) => state.user !== null);
    const [, navigate] = useLocation();
    useEffect(() => {
        const code = signedIn ? takeInvite() : null;
        if (code) navigate(invitePath(code));
    }, [signedIn, navigate]);
}

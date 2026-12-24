import { create } from 'zustand';
import {
    getSession,
    signIn as startSignIn,
    signOut as endSession,
    type AuthProvider,
    type AuthSession,
} from '@/engine/accounts/auth';
import { signInWithEmail, signUpWithEmail, verifyEmailCode } from '@/engine/accounts/email';
import { startCloudSync } from '@/engine/accounts/sync';
import { startShared } from '@/engine/shared/live';
import { forgetSharedExcept } from '@/engine/storage/playlists';
import type { AuthUser } from '@/engine/types';
import { errorMessage } from '@/lib/error';

type AuthStatus = 'idle' | 'loading' | 'signed-in' | 'signed-out';

interface AuthState {
    user: AuthUser | null;
    session: AuthSession | null;
    status: AuthStatus;
    error: string | null;
    syncError: string | null;
    refresh: () => Promise<void>;
    signIn: (provider: AuthProvider) => Promise<void>;
    signInWithEmail: (email: string, password: string) => Promise<void>;
    signUpWithEmail: (email: string, password: string) => Promise<void>;
    verifyEmail: (email: string, password: string, code: string) => Promise<void>;
    signOut: () => Promise<void>;
}

let stopSync: (() => void) | null = null;

const startSession = (account: string, onSyncError: (error: unknown) => void) => {
    const stops = [startCloudSync(onSyncError), startShared(account)];
    return () => stops.forEach((stop) => stop());
};
let refreshId = 0;

export const useAuth = create<AuthState>()((set, get) => {
    const onSyncError = (error: unknown) => set({ syncError: errorMessage(error) });

    const applySession = (session: AuthSession | null) => {
        const changed = get().user?.id !== session?.user.id;
        if (changed) {
            stopSync?.();
            stopSync = session ? startSession(session.user.id, onSyncError) : null;
        }
        set({
            session,
            user: session?.user ?? null,
            status: session ? 'signed-in' : 'signed-out',
            ...(changed ? { syncError: null } : {}),
        });
    };

    const startEmailSession = async (request: () => Promise<AuthSession | null>) => {
        set({ error: null });
        const session = await request();
        refreshId++;
        applySession(session);
    };

    return {
        user: null,
        session: null,
        status: 'idle',
        error: null,
        syncError: null,

        refresh: async () => {
            const id = ++refreshId;
            if (get().status === 'idle') set({ status: 'loading' });
            try {
                const session = await getSession();
                if (id === refreshId) applySession(session);
            } catch (error) {
                if (id !== refreshId) return;
                set({ error: errorMessage(error) });
                applySession(null);
            }
        },

        signIn: async (provider) => {
            set({ error: null });
            try {
                await startSignIn(provider);
            } catch (error) {
                set({ error: errorMessage(error) });
            }
        },

        signInWithEmail: (email, password) => startEmailSession(() => signInWithEmail(email, password)),

        signUpWithEmail: (email, password) => startEmailSession(() => signUpWithEmail(email, password)),

        verifyEmail: (email, password, code) => startEmailSession(() => verifyEmailCode(email, password, code)),

        signOut: async () => {
            refreshId++;
            stopSync?.();
            stopSync = null;
            try {
                await endSession();
            } catch (error) {
                set({ error: errorMessage(error) });
            } finally {
                applySession(null);
                await forgetSharedExcept(null);
            }
        },
    };
});

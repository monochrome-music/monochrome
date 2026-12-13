import { create } from 'zustand';
import {
    consumeOAuthRedirect,
    getSession,
    signIn as startSignIn,
    signOut as endSession,
    type AuthProvider,
    type AuthSession,
} from '@/engine/accounts/auth';
import { signInWithEmail, signUpWithEmail, verifyEmailCode } from '@/engine/accounts/email';
import { mergeCloudLibrary, startCloudSync } from '@/engine/accounts/sync';
import type { AuthUser } from '@/engine/types';
import { errorMessage } from '@/lib/error';

type AuthStatus = 'idle' | 'loading' | 'signed-in' | 'signed-out';

interface AuthState {
    user: AuthUser | null;
    session: AuthSession | null;
    status: AuthStatus;
    error: string | null;
    syncError: string | null;
    init: () => Promise<void>;
    refresh: () => Promise<void>;
    signIn: (provider: AuthProvider) => Promise<void>;
    signInWithEmail: (email: string, password: string) => Promise<void>;
    signUpWithEmail: (email: string, password: string) => Promise<void>;
    verifyEmail: (email: string, password: string, code: string) => Promise<void>;
    signOut: () => Promise<void>;
}

let stopSync: (() => void) | null = null;
let refreshId = 0;

export const useAuth = create<AuthState>()((set, get) => {
    const onSyncError = (error: unknown) => set({ syncError: errorMessage(error) });

    const applySession = (session: AuthSession | null) => {
        const wasSignedIn = get().user?.id;
        set({ session, user: session?.user ?? null, status: session ? 'signed-in' : 'signed-out' });
        if (session && wasSignedIn !== session.user.id) {
            stopSync?.();
            stopSync = startCloudSync(onSyncError);
            mergeCloudLibrary().catch(onSyncError);
        } else if (!session) {
            stopSync?.();
            stopSync = null;
        }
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

        init: async () => {
            try {
                consumeOAuthRedirect();
            } catch (error) {
                set({ error: errorMessage(error) });
            }
            await get().refresh();
        },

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
            try {
                await endSession();
            } catch (error) {
                set({ error: errorMessage(error) });
            } finally {
                applySession(null);
            }
        },
    };
});

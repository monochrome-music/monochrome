import { Mail } from 'lucide-react';
import { siDiscord, siGithub, siGoogle } from 'simple-icons';
import { useState } from 'react';
import type { AuthProvider } from '@/engine/accounts/auth';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { BrandIcon, Button, toast } from '@/ui';
import styles from './Account.module.css';
import { openEmailAuth } from './emailAuthStore';

const PROVIDERS: readonly { id: AuthProvider; label: string; icon: typeof siDiscord; available: boolean }[] = [
    { id: 'discord', label: 'Discord', icon: siDiscord, available: true },
    { id: 'google', label: 'Google', icon: siGoogle, available: false },
    { id: 'github', label: 'GitHub', icon: siGithub, available: false },
];

export function SignInPanel() {
    const [pending, setPending] = useState<AuthProvider | null>(null);
    const error = useAuth((state) => state.error);

    const signIn = async (provider: AuthProvider) => {
        setPending(provider);
        try {
            await useAuth.getState().signIn(provider);
        } catch (failure) {
            toast.error('Sign-in failed', { description: errorMessage(failure) });
        } finally {
            setPending(null);
        }
    };

    return (
        <section className={styles.panel} aria-labelledby="account-sign-in">
            <h2 id="account-sign-in" className={styles.panelTitle}>
                Sign in
            </h2>
            <p className={styles.text}>Make an account to sync your library, playlists and history between devices.</p>
            <div className={styles.providers}>
                {PROVIDERS.map((provider) => (
                    <Button
                        key={provider.id}
                        variant={provider.available ? 'primary' : 'secondary'}
                        size="lg"
                        fullWidth
                        icon={<BrandIcon icon={provider.icon} size={18} />}
                        disabled={!provider.available || pending !== null}
                        loading={pending === provider.id}
                        onClick={() => void signIn(provider.id)}
                    >
                        {provider.available ? `Continue with ${provider.label}` : `${provider.label} (unavailable)`}
                    </Button>
                ))}
                <Button
                    variant="secondary"
                    size="lg"
                    fullWidth
                    icon={<Mail size={18} />}
                    disabled={pending !== null}
                    onClick={openEmailAuth}
                >
                    Continue with email
                </Button>
            </div>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <p className={styles.fine}>
                We only store your music data and a randomized ID. When you use a sign-in provider, it never shares your
                password with us.
            </p>
        </section>
    );
}

import { Mail } from 'lucide-react';
import { siDiscord, siGithub, siGoogle } from 'simple-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuthProvider } from '@/engine/accounts/auth';
import { i18n } from '@/i18n';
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
    const { t } = useTranslation();
    const [pending, setPending] = useState<AuthProvider | null>(null);
    const error = useAuth((state) => state.error);

    const signIn = async (provider: AuthProvider) => {
        setPending(provider);
        try {
            await useAuth.getState().signIn(provider);
        } catch (failure) {
            toast.error(i18n.t('account.signIn.failed'), { description: errorMessage(failure) });
        } finally {
            setPending(null);
        }
    };

    return (
        <section className={styles.panel} aria-labelledby="account-sign-in">
            <h2 id="account-sign-in" className={styles.panelTitle}>
                {t('common.actions.signIn')}
            </h2>
            <p className={styles.text}>{t('account.signIn.description')}</p>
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
                        {provider.available
                            ? t('account.signIn.continueWith', { provider: provider.label })
                            : t('account.signIn.providerUnavailable', { provider: provider.label })}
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
                    {t('account.signIn.continueWithEmail')}
                </Button>
            </div>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <p className={styles.fine}>{t('account.signIn.privacy')}</p>
        </section>
    );
}

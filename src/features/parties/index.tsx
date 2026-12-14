import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { authBaseUrl } from '@/engine/accounts/config';
import { useQuery } from '@/features/shared';
import { i18n } from '@/i18n';
import { useAuth } from '@/stores/auth';
import { useParty } from '@/stores/party';
import { Button, ButtonLink, Input, toast } from '@/ui';
import styles from './Parties.module.css';

const checkHealth = async (signal: AbortSignal): Promise<boolean> => {
    const response = await fetch(`${authBaseUrl()}/health`, { signal });
    return response.ok;
};

function CreatePartyForm({ disabled }: { disabled: boolean }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const connecting = useParty((state) => state.status === 'connecting');
    const [name, setName] = useState('');

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const id = await useParty.getState().create(name);
        if (id) navigate(`/party/${id}`);
        else toast.error(i18n.t('party.landing.createFailed'), { description: useParty.getState().error ?? undefined });
    };

    return (
        <form className={styles.form} onSubmit={submit}>
            <Input
                size="lg"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('party.landing.namePlaceholder')}
                aria-label={t('party.landing.nameLabel')}
                maxLength={100}
                disabled={disabled}
            />
            <Button type="submit" variant="primary" size="lg" fullWidth loading={connecting} disabled={disabled}>
                {t('party.landing.create')}
            </Button>
        </form>
    );
}

export default function PartiesPage() {
    const { t } = useTranslation();
    const signedIn = useAuth((state) => state.user !== null);
    const party = useParty((state) => state.party);
    const health = useQuery('parties:health', checkHealth);
    const unavailable = health.error !== null || health.data === false;

    return (
        <div className={styles.landing}>
            <h1 className={styles.title}>{t('party.landing.title')}</h1>
            <p className={styles.lede}>{t('party.landing.lede')}</p>
            {unavailable && (
                <div className={styles.notice} role="status">
                    <strong>{t('party.landing.unavailableTitle')}</strong>
                    {t('party.landing.unavailable')}
                </div>
            )}
            <div className={styles.panel}>
                {!signedIn && (
                    <div className={styles.auth}>
                        <p>{t('party.landing.guestHint')}</p>
                        <ButtonLink href="/account" size="sm">
                            {t('party.landing.signIn')}
                        </ButtonLink>
                    </div>
                )}
                {party ? (
                    <div className={styles.form}>
                        <p className={styles.hint}>{t('party.landing.alreadyIn')}</p>
                        <ButtonLink href={`/party/${party.party.id}`} variant="primary" size="lg" fullWidth>
                            {t('party.landing.return')}
                        </ButtonLink>
                    </div>
                ) : (
                    <CreatePartyForm disabled={unavailable} />
                )}
            </div>
        </div>
    );
}

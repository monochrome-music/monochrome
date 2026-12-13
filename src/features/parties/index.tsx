import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { authBaseUrl } from '@/engine/accounts/config';
import { useQuery } from '@/features/shared';
import { useAuth } from '@/stores/auth';
import { useParty } from '@/stores/party';
import { Button, ButtonLink, Input, toast } from '@/ui';
import styles from './Parties.module.css';

const checkHealth = async (signal: AbortSignal): Promise<boolean> => {
    const response = await fetch(`${authBaseUrl()}/health`, { signal });
    return response.ok;
};

function CreatePartyForm({ disabled }: { disabled: boolean }) {
    const [, navigate] = useLocation();
    const connecting = useParty((state) => state.status === 'connecting');
    const [name, setName] = useState('');

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const id = await useParty.getState().create(name);
        if (id) navigate(`/party/${id}`);
        else toast.error('Could not create party', { description: useParty.getState().error ?? undefined });
    };

    return (
        <form className={styles.form} onSubmit={submit}>
            <Input
                size="lg"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Party Name"
                aria-label="Party name"
                maxLength={100}
                disabled={disabled}
            />
            <Button type="submit" variant="primary" size="lg" fullWidth loading={connecting} disabled={disabled}>
                Create Listening Party
            </Button>
        </form>
    );
}

export default function PartiesPage() {
    const signedIn = useAuth((state) => state.user !== null);
    const party = useParty((state) => state.party);
    const health = useQuery('parties:health', checkHealth);
    const unavailable = health.error !== null || health.data === false;

    return (
        <div className={styles.landing}>
            <h1 className={styles.title}>Listening Parties</h1>
            <p className={styles.lede}>
                Listen to music together with your friends in real time. Host controls the music, everyone enjoys it.
            </p>
            {unavailable && (
                <div className={styles.notice} role="status">
                    <strong>Temporarily unavailable</strong>
                    Listening parties could not connect to the realtime server. Try again in a moment.
                </div>
            )}
            <div className={styles.panel}>
                {!signedIn && (
                    <div className={styles.auth}>
                        <p>Hosting as a guest works. Sign in to use your profile name and avatar in chat.</p>
                        <ButtonLink href="/account" size="sm">
                            Sign In
                        </ButtonLink>
                    </div>
                )}
                {party ? (
                    <div className={styles.form}>
                        <p className={styles.hint}>You are already in a listening party.</p>
                        <ButtonLink href={`/party/${party.party.id}`} variant="primary" size="lg" fullWidth>
                            Return to Party
                        </ButtonLink>
                    </div>
                ) : (
                    <CreatePartyForm disabled={unavailable} />
                )}
            </div>
        </div>
    );
}

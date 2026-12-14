import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import type { JoinPrompt } from '@/engine/party/profile';
import { useParty } from '@/stores/party';
import { Spinner, toast } from '@/ui';
import { JoinModal } from './JoinModal';
import styles from './Party.module.css';

export function PartyJoin({ partyId }: { partyId: string }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const [prompt, setPrompt] = useState<JoinPrompt | null>(null);

    const join = async (nickname?: string) => {
        setPrompt(null);
        if (await useParty.getState().join(partyId, nickname)) return;
        toast.error(t('party.join.failed'));
        navigate('/parties');
    };

    const onPrompt = useEffectEvent((next: JoinPrompt) => {
        if (next.kind === 'none') void join();
        else setPrompt(next);
    });

    useEffect(() => {
        let active = true;
        useParty.getState().dismissEnded();
        void useParty
            .getState()
            .prepareJoin(partyId)
            .then((next) => {
                if (active) onPrompt(next);
            });
        return () => {
            active = false;
        };
    }, [partyId]);

    return (
        <div className={styles.joining}>
            <Spinner label={t('party.join.joining')} />
            {prompt && prompt.kind !== 'none' && (
                <JoinModal
                    prompt={prompt}
                    onJoin={(nickname) => void join(nickname)}
                    onCancel={() => navigate('/parties')}
                />
            )}
        </div>
    );
}

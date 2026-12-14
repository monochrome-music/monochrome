import { useEffect } from 'react';
import { useLocation, useParams } from 'wouter';
import { i18n } from '@/i18n';
import { useParty } from '@/stores/party';
import { toast } from '@/ui';
import { PartyJoin } from './PartyJoin';
import { PartyRoom } from './PartyRoom';

export default function PartyPage() {
    const { id = '' } = useParams<{ id: string }>();
    const [, navigate] = useLocation();
    const state = useParty((s) => s.party);

    useEffect(
        () =>
            useParty.subscribe((next, prev) => {
                if (!next.ended || prev.ended) return;
                toast(i18n.t('party.ended.title'), { description: i18n.t('party.ended.description') });
                useParty.getState().dismissEnded();
                navigate('/parties');
            }),
        [navigate]
    );

    if (state?.party.id === id) return <PartyRoom state={state} />;
    return <PartyJoin key={id} partyId={id} />;
}

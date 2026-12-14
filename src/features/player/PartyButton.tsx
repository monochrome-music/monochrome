import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { useParty } from '@/stores/party';
import { IconButton } from '@/ui';

export function PartyButton() {
    const { t } = useTranslation();
    const party = useParty((state) => state.party);
    const [, navigate] = useLocation();
    if (!party) return null;
    const count = party.members.length;
    const summary = t('player.partyButton.summary', {
        name: party.party.name || t('player.partyButton.defaultName'),
        count,
    });
    return (
        <IconButton
            label={t('player.partyButton.open', { summary })}
            title={summary}
            icon={<Users />}
            size="sm"
            round
            active
            onClick={() => navigate(`/party/${party.party.id}`)}
        />
    );
}

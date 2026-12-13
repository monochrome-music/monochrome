import { Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { useParty } from '@/stores/party';
import { IconButton } from '@/ui';

export function PartyButton() {
    const party = useParty((state) => state.party);
    const [, navigate] = useLocation();
    if (!party) return null;
    const count = party.members.length;
    const summary = `${party.party.name || 'Listening Party'} (${count} listener${count === 1 ? '' : 's'})`;
    return (
        <IconButton
            label={`Open listening party: ${summary}`}
            title={summary}
            icon={<Users />}
            size="sm"
            round
            active
            onClick={() => navigate(`/party/${party.party.id}`)}
        />
    );
}

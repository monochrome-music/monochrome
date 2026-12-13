import type { PartyRequest } from '@/engine/party/types';
import { coverSrc } from '@/features/shared';
import { trackArtists } from '@/features/shared/paths';
import { useParty } from '@/stores/party';
import { Button, Cover, toast } from '@/ui';
import { Panel } from './Panel';
import styles from './Party.module.css';

interface RequestsPanelProps {
    requests: readonly PartyRequest[];
    isHost: boolean;
}

const accept = async (request: PartyRequest) => {
    await useParty.getState().acceptRequest(request.id);
    toast.success(`Added "${request.track.title}" to queue`);
};

export function RequestsPanel({ requests, isHost }: RequestsPanelProps) {
    return (
        <Panel title="Requests">
            {requests.length === 0 ? (
                <p className={styles.empty}>No requests yet. Right-click a song and choose Request.</p>
            ) : (
                <div className={styles.list}>
                    {requests.map((request) => {
                        const { track } = request;
                        const artists = trackArtists(track)
                            .map((artist) => artist.name)
                            .join(', ');
                        return (
                            <div key={request.id} className={styles.row}>
                                <Cover src={coverSrc(track.album?.cover, 160)} alt="" size="sm" />
                                <div className={styles.info}>
                                    <div className={styles.name}>{track.title || 'Unknown title'}</div>
                                    <div className={styles.sub}>
                                        {artists} · {request.requestedBy || 'Member'}
                                    </div>
                                </div>
                                {isHost && (
                                    <Button size="sm" pill onClick={() => void accept(request)}>
                                        Queue
                                    </Button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </Panel>
    );
}

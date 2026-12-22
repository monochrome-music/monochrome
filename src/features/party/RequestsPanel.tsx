import { useTranslation } from 'react-i18next';
import type { PartyRequest } from '@/engine/party/types';
import { trackArtists } from '@/features/shared/paths';
import { i18n } from '@/i18n';
import { formatList } from '@/i18n/format';
import { useParty } from '@/stores/party';
import { Button, Cover, toast } from '@/ui';
import { Panel } from './Panel';
import styles from './Party.module.css';
import { useCovers } from '@/stores/customCovers';

interface RequestsPanelProps {
    requests: readonly PartyRequest[];
    isHost: boolean;
}

const accept = async (request: PartyRequest) => {
    await useParty.getState().acceptRequest(request.id);
    toast.success(i18n.t('party.requests.added', { title: request.track.title }));
};

export function RequestsPanel({ requests, isHost }: RequestsPanelProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    return (
        <Panel title={t('party.requests.title')}>
            {requests.length === 0 ? (
                <p className={styles.empty}>{t('party.requests.empty')}</p>
            ) : (
                <div className={styles.list}>
                    {requests.map((request) => {
                        const { track } = request;
                        const artists = formatList(trackArtists(track).map((artist) => artist.name));
                        return (
                            <div key={request.id} className={styles.row}>
                                <Cover src={covers.track(track, 160)} alt="" size="sm" />
                                <div className={styles.info}>
                                    <div className={styles.name}>{track.title || t('party.requests.unknownTitle')}</div>
                                    <div className={styles.sub}>
                                        {t('party.requests.byline', {
                                            artists,
                                            requester: request.requestedBy || t('party.requests.member'),
                                        })}
                                    </div>
                                </div>
                                {isHost && (
                                    <Button size="sm" pill onClick={() => void accept(request)}>
                                        {t('party.requests.queue')}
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

import type { PartyState } from '@/engine/party/types';
import { MembersPanel } from './MembersPanel';
import { PartyChat } from './PartyChat';
import { PartyHero } from './PartyHero';
import { RequestsPanel } from './RequestsPanel';
import styles from './Party.module.css';

export function PartyRoom({ state }: { state: PartyState }) {
    return (
        <div className={styles.room}>
            <div className={styles.main}>
                <PartyHero state={state} />
                <div className={styles.panels}>
                    <MembersPanel members={state.members} memberId={state.memberId} />
                    <RequestsPanel requests={state.requests} isHost={state.role === 'host'} />
                </div>
            </div>
            <PartyChat state={state} />
        </div>
    );
}

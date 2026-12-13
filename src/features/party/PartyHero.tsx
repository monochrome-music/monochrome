import { Link2, LogOut } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useLocation } from 'wouter';
import type { PartyState } from '@/engine/party/types';
import { coverSrc, copyLink } from '@/features/shared';
import { useParty } from '@/stores/party';
import { confirm } from '@/ui';
import { NowPlayingCard } from './NowPlayingCard';
import styles from './PartyHero.module.css';

export function PartyHero({ state }: { state: PartyState }) {
    const [, navigate] = useLocation();
    const { party, members, role } = state;
    const isHost = role === 'host';
    const hostName = party.hostName || members.find((member) => member.isHost)?.name || 'Unknown';
    const cover = party.currentTrack ? coverSrc(party.currentTrack.album?.cover, 640) : null;
    const coverStyle = cover
        ? ({ '--party-cover': `url("${cover.replace(/["\\\n]/g, '')}")` } as CSSProperties)
        : undefined;

    const leave = async () => {
        if (isHost) {
            const end = await confirm({
                title: 'End Party?',
                description: 'Leaving will end the party for everyone. Are you sure?',
                confirmLabel: 'End Party',
                danger: true,
            });
            if (!end) return;
        }
        await useParty.getState().leave(isHost);
        navigate('/parties');
    };

    return (
        <section className={styles.hero} data-cover={cover ? '' : undefined} style={coverStyle}>
            <div className={styles.backdrop} aria-hidden="true" />
            <div className={styles.top}>
                <span className={styles.live}>
                    <span className={styles.dot} />
                    Listening Party
                </span>
                <div className={styles.actions}>
                    <button
                        type="button"
                        className={styles.action}
                        onClick={() => void copyLink(`/party/${party.id}`)}
                        aria-label="Copy invite"
                    >
                        <Link2 />
                        <span>Copy invite</span>
                    </button>
                    <button
                        type="button"
                        className={styles.action}
                        data-danger=""
                        onClick={() => void leave()}
                        aria-label="Leave"
                    >
                        <LogOut />
                        <span>Leave</span>
                    </button>
                </div>
            </div>
            <div className={styles.head}>
                <h1 className={styles.title}>{party.name}</h1>
                <p className={styles.meta}>
                    Hosted by {hostName} · {members.length} listening
                </p>
            </div>
            <NowPlayingCard track={party.currentTrack} isPlaying={party.isPlaying} isHost={isHost} cover={cover} />
        </section>
    );
}
